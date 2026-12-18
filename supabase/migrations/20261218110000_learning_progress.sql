-- Steps of a learning plan the person marked as done (indexes into plan.steps)
alter table public.learning_plans add column completed_steps integer[] not null default '{}';
