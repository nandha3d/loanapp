-- Editable starter plans for standalone Chit workspaces. Existing plans and subscriptions are preserved.
INSERT INTO subscription_plan_catalogs
  (id, plan, display_name, monthly_price, max_branches, max_agents, max_active_loans,
   max_active_chit_groups, max_members_per_chit, features, is_active, sort_order, created_at, updated_at)
VALUES
  ('catalog-chit-starter', 'chit-starter', 'Chit Starter', 499, 1, 5, 0, 5, 100, '[]', true, 101, NOW(3), NOW(3)),
  ('catalog-chit-growth', 'chit-growth', 'Chit Growth', 999, 3, 15, 0, 20, 250, '[]', true, 102, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE id = id;
