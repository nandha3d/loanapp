import '../app/customer.css';
import styles from './member.module.css';

export default function MemberPortalLayout({ children }: { children: React.ReactNode }) {
  return <div className={`nidhi-customer ${styles.shell}`}>{children}</div>;
}
