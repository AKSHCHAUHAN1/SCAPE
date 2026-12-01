output "service_endpoint" {
  value = module.api.service_endpoint
}

output "deploy_role_arn" {
  value = module.api.deploy_role_arn
}

output "resource_arns" {
  value = module.api.resource_arns
}

output "compute_mode" {
  value = module.api.compute_mode
}

output "ec2_instance_type" {
  value = module.api.ec2_instance_type
}

output "repository_url" {
  value = module.api.repository_url
}

output "ecr_repository_url" {
  value = module.api.ecr_repository_url
}

output "ecs_cluster_name" {
  value = module.api.ecs_cluster_name
}

output "ecs_service_name" {
  value = module.api.ecs_service_name
}

output "ecs_task_definition_family" {
  value = module.api.ecs_task_definition_family
}

output "s3_bucket_name" {
  value = module.api.s3_bucket_name
}

output "cloudfront_distribution_id" {
  value = module.api.cloudfront_distribution_id
}

output "vpc_id" {
  value = module.api.vpc_id
}

output "alb_dns_name" {
  value = module.api.alb_dns_name
}

output "rds_endpoint" {
  value     = module.api.rds_endpoint
  sensitive = true
}

output "cloudwatch_log_group" {
  value = module.api.cloudwatch_log_group
}
