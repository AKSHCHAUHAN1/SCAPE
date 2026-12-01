-- Seed the real service template catalog only.
-- No users, teams, services, deployments, costs, or audit events are fabricated.

-- ============================================
-- Service Templates
-- ============================================
INSERT INTO service_templates (id, name, description, cloud_provider, resource_types, terraform_module_path, cicd_template_path, is_active, template_type) VALUES
  (
    'c1d2e3f4-0001-4000-8000-000000000001',
    'Node.js API',
    'Node.js 24 API with Express/HTTP and optional PostgreSQL (RDS), deployed on ECS using Fargate or EC2 behind an ALB.',
    'aws',
    '["Node.js 24", "ECS", "EC2 / Fargate", "RDS PostgreSQL", "ECR", "ALB"]'::JSONB,
    'terraform/modules/nodejs-api',
    'templates/workflows/nodejs-api.yml.hbs',
    true,
    'nodejs-api'
  ),
  (
    'c1d2e3f4-0002-4000-8000-000000000002',
    'Static Frontend',
    'Static website hosted on a private S3 bucket and served through CloudFront. Ideal for React, Vue, or plain HTML sites.',
    'aws',
    '["S3", "CloudFront", "OAI", "Static Build"]'::JSONB,
    'terraform/modules/static-frontend',
    'templates/workflows/static-frontend.yml.hbs',
    true,
    'static-frontend'
  ),
  (
    'c1d2e3f4-0003-4000-8000-000000000003',
    'Python FastAPI',
    'Python 3.12 FastAPI service tested with pytest, containerized and deployed to Amazon ECS with optional PostgreSQL and ALB.',
    'aws',
    '["Python 3.12", "FastAPI", "ECS", "EC2 / Fargate", "RDS PostgreSQL", "ECR"]'::JSONB,
    'terraform/modules/python-api',
    'templates/workflows/python-api.yml.hbs',
    true,
    'python-api'
  ),
  (
    'c1d2e3f4-0004-4000-8000-000000000004',
    'Containerized API',
    'Bring your own Dockerfile and runtime (Go, Rust, Java, Python, etc.) on Amazon ECS behind an ALB with optional RDS.',
    'aws',
    '["Docker", "ECS", "EC2 / Fargate", "ECR", "ALB", "VPC"]'::JSONB,
    'terraform/modules/container-api',
    'templates/workflows/container-api.yml.hbs',
    true,
    'container-api'
  )
ON CONFLICT (name) DO NOTHING;
