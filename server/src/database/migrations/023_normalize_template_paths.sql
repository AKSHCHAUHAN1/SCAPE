-- Ensure all seeded templates use the consistent templates/workflows/*.yml.hbs path prefix.
UPDATE service_templates
SET cicd_template_path = 'templates/' || cicd_template_path
WHERE cicd_template_path LIKE 'workflows/%';
