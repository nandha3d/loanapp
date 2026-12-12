"""Measure recovery using a disposable, quiesced, single-tenant loopback MySQL database."""

import argparse
import hashlib
import json
import re
import subprocess
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path


LEDGER_TABLES = (
    "nidhi_financial_events",
    "journal_entries",
    "journal_lines",
    "bank_statement_lines",
    "nidhi_collection_receipts",
    "nidhi_collection_receipt_items",
)
SCHEMA = re.compile(r"nidhi_sandbox_[a-z0-9_]+\Z")
TENANT = re.compile(r"[a-zA-Z0-9_-]{1,128}\Z")
TRIGGER_COMMENT = re.compile(
    rb"^DELIMITER ;;\r?\n/\*!50003 CREATE\*/ /\*!50017 (DEFINER=[^\r\n]+?)\*/ "
    rb"/\*!50003 (TRIGGER .*?) \*/;;\r?\nDELIMITER ;\r?\n",
    re.MULTILINE | re.DOTALL,
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--user", required=True)
    parser.add_argument("--login-path")
    parser.add_argument("--source", required=True)
    parser.add_argument("--target", required=True)
    parser.add_argument("--confirm-tenant", required=True)
    parser.add_argument("--require-nominee-proof", action="store_true")
    parser.add_argument("--require-workflow-evidence", action="store_true")
    args = parser.parse_args()
    if not all(SCHEMA.fullmatch(name) for name in (args.source, args.target)) or args.source == args.target:
        parser.error("Specify two distinct nidhi_sandbox_* schemas.")
    if not TENANT.fullmatch(args.confirm_tenant):
        parser.error("Specify the exact synthetic tenant ID.")

    # Suppress client option files so this drill cannot inherit a remote socket or host.
    connection = ["--no-defaults"]
    if args.login_path:
        connection.append("--login-path=" + args.login_path)
    connection.extend([
        "--protocol=TCP", "--host=127.0.0.1", f"--port={args.port}", f"--user={args.user}",
    ])

    def read(schema, sql):
        return subprocess.check_output(
            ["mysql", *connection, "--connect-timeout=5", "--batch", "--skip-column-names", schema, "-e", sql],
            timeout=60,
        )

    def fingerprint(schema):
        ledger = hashlib.sha256()
        counts = {}
        tables = LEDGER_TABLES + ("nidhi_nominee_proofs",) if args.require_nominee_proof else LEDGER_TABLES
        if args.require_workflow_evidence:
            tables += ("nidhi_encrypted_evidence", "nidhi_workflow_requests", "nidhi_workflow_revisions")
        for table in tables:
            sql = f"SELECT * FROM `{table}` ORDER BY id"
            command = ["mysql", *connection, "--batch", "--quick", "--skip-column-names", schema, "-e", sql]
            ledger.update(f"{table}\n".encode())
            with subprocess.Popen(command, stdout=subprocess.PIPE) as client:
                count = 0
                for row in client.stdout:
                    ledger.update(row)
                    count += 1
                if client.wait(timeout=60):
                    raise RuntimeError(f"Cannot fingerprint {table}")
            counts[table] = count
        triggers = read(schema, """
            SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE, ACTION_TIMING,
              TRIM(TRAILING ';' FROM REPLACE(ACTION_STATEMENT, CHAR(13), ''))
            FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() ORDER BY TRIGGER_NAME
        """)
        if not triggers.strip():
            raise RuntimeError("The source and restore must include ledger immutability triggers")
        ledger.update(triggers)
        return ledger.hexdigest(), counts

    tenants = read(args.source, "SELECT id FROM tenants ORDER BY id").decode().splitlines()
    if tenants != [args.confirm_tenant]:
        parser.error("Source must contain exactly the confirmed synthetic tenant.")
    objects = read(args.target, "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()")
    if int(objects) != 0:
        parser.error("Restore target must be an empty, pre-created disposable schema.")
    source_before, counts = fingerprint(args.source)
    if not counts["nidhi_financial_events"] or not counts["journal_lines"]:
        parser.error("Source must contain posted synthetic financial activity.")
    if args.require_nominee_proof and not counts["nidhi_nominee_proofs"]:
        parser.error("Source must contain encrypted nominee proof.")

    if args.require_workflow_evidence:
        if not all(counts[t] for t in ("nidhi_encrypted_evidence", "nidhi_workflow_requests", "nidhi_workflow_revisions")):
            parser.error("Source must contain workflow requests, revisions and encrypted evidence.")
        if int(read(args.source, "SELECT COUNT(*) FROM nidhi_encrypted_evidence WHERE encrypted_content NOT LIKE 'enc:field:v1:%'")):
            parser.error("Workflow evidence must be encrypted.")

    marker = f"wp25_recovery_{uuid.uuid4().hex}"

    def add_marker(schema, key):
        read(schema, f"""
            INSERT INTO app_settings (id, tenant_id, `key`, value, `group`, created_at, updated_at)
            VALUES ('{uuid.uuid4().hex}', '{args.confirm_tenant}', '{key}', '1', 'wp25_drill', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))
        """)

    with tempfile.TemporaryDirectory(prefix="nidhi-recovery-") as folder:
        dump = Path(folder) / "sandbox.sql"
        add_marker(args.source, marker)
        recoverable_write = time.monotonic_ns()
        snapshot_wall = datetime.now(timezone.utc).isoformat()
        subprocess.run(
            ["mysqldump", *connection, "--single-transaction", "--quick", "--skip-lock-tables",
             "--no-tablespaces", "--set-gtid-purged=OFF", f"--result-file={dump}", args.source],
            check=True, timeout=120,
        )
        source_after, _ = fingerprint(args.source)
        if source_before != source_after:
            raise RuntimeError("Source ledger changed during the backup. Quiesce activity and repeat.")
        # The Windows client misparses mysqldump's in-stream DELIMITER commands.
        # Restore table data first, then send the original trigger definitions together.
        sql = dump.read_bytes()
        definitions = [b"CREATE " + match[1] + b" " + match[2] for match in TRIGGER_COMMENT.finditer(sql)]
        data_sql = TRIGGER_COMMENT.sub(b"", sql)
        if not definitions or b"\nDELIMITER " in data_sql:
            raise RuntimeError("Expected mysqldump trigger definitions were missing")
        backup_checksum = hashlib.sha256(sql).hexdigest()

        add_marker(args.source, marker + "_later")
        loss_at = time.monotonic_ns()
        subprocess.run(["mysql", *connection, "--binary-mode", args.target],
                       input=data_sql, check=True, timeout=120)
        delimiter = f"WP25_{uuid.uuid4().hex[:8]}"
        end_statement = delimiter.encode() + b"\n"
        subprocess.run(["mysql", *connection, "--binary-mode", f"--delimiter={delimiter}", args.target],
                       input=end_statement.join(definitions) + end_statement, check=True, timeout=120)
        recovered, restored_counts = fingerprint(args.target)
        marker_count = read(args.target, f"SELECT COALESCE(SUM(`key` = '{marker}'), 0), "
                           f"COALESCE(SUM(`key` = '{marker}_later'), 0) FROM app_settings")
        if marker_count.strip() != b"1\t0" or source_before != recovered or counts != restored_counts:
            raise RuntimeError("Restored ledger, triggers, row counts or recovery markers do not match")
        finished_at = time.monotonic_ns()
        print(json.dumps({
            "status": "VERIFIED_ISOLATED_RESTORE",
            "mysqlVersion": read(args.source, "SELECT VERSION()").decode().strip(),
            "snapshotUtc": snapshot_wall,
            "sourceSchema": args.source,
            "restoreSchema": args.target,
            "backupBytes": dump.stat().st_size,
            "backupSha256": backup_checksum,
            "sourceLedgerSha256": source_before,
            "restoredLedgerSha256": recovered,
            "restoredRowCounts": restored_counts,
            "rpoMs": round((loss_at - recoverable_write) / 1_000_000),
            "rtoMs": round((finished_at - loss_at) / 1_000_000),
        }, indent=2))


if __name__ == "__main__":
    main()
