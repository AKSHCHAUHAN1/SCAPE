-- Add template-specific service configuration and separate API Terraform modules.
UPDATE service_templates
SET
  resource_types = '["Node.js 24", "ECS", "EC2 / Fargate", "RDS PostgreSQL", "ECR", "ALB"]'::JSONB,
  terraform_module_path = 'terraform/modules/nodejs-api'
WHERE template_type = 'nodejs-api';

UPDATE service_templates
SET
  resource_types = '["Python 3.12", "FastAPI", "ECS", "EC2 / Fargate", "RDS PostgreSQL", "ECR"]'::JSONB,
  terraform_module_path = 'terraform/modules/python-api'
WHERE template_type = 'python-api';

UPDATE service_templates
SET
  resource_types = '["Docker", "ECS", "EC2 / Fargate", "ECR", "ALB", "VPC"]'::JSONB,
  terraform_module_path = 'terraform/modules/container-api'
WHERE template_type = 'container-api';

UPDATE service_templates
SET
  resource_types = '["S3", "CloudFront", "OAI", "Static Build"]'::JSONB
WHERE template_type = 'static-frontend';

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS include_database BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS container_port INTEGER NOT NULL DEFAULT 3000
    CHECK (container_port BETWEEN 1 AND 65535),
  ADD COLUMN IF NOT EXISTS health_check_path VARCHAR(255) NOT NULL DEFAULT '/health',
  ADD COLUMN IF NOT EXISTS build_command VARCHAR(255),
  ADD COLUMN IF NOT EXISTS output_directory VARCHAR(100);

UPDATE services s
SET
  include_database = false,
  health_check_path = '/',
  build_command = COALESCE(s.build_command, 'npm run build'),
  output_directory = COALESCE(s.output_directory, 'dist')
FROM service_templates st
WHERE s.template_id = st.id
  AND st.template_type = 'static-frontend';
