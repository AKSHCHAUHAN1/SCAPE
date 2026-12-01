module "api" {
  source = "../ecs-api-base"

  template_type        = "python-api"
  service_name         = var.service_name
  service_id           = var.service_id
  region               = var.region
  environment          = var.environment
  owner_id             = var.owner_id
  owner_team           = var.owner_team
  github_repository    = var.github_repository
  github_owner_id      = var.github_owner_id
  github_repository_id = var.github_repository_id
  compute_mode         = var.compute_mode
  ec2_instance_type    = var.ec2_instance_type
  requested_vcpu       = var.requested_vcpu
  requested_memory_gib = var.requested_memory_gib
  container_port       = var.container_port
  health_check_path    = var.health_check_path
  include_database     = var.include_database
  runtime_env = {
    APP_ENV          = var.environment
    PYTHONUNBUFFERED = "1"
  }
  tags = var.tags
}
