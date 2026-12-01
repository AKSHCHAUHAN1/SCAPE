output "service_endpoint" {
  description = "URL of the deployed service (ALB DNS)"
  value       = "http://${aws_lb.main.dns_name}"
}

output "deploy_role_arn" {
  description = "GitHub Actions OIDC role scoped to this service's repository"
  value       = aws_iam_role.github_deploy.arn
}

output "resource_arns" {
  description = "List of ARNs for all provisioned resources"
  value = concat(
    [
      aws_ecs_cluster.main.arn,
      aws_ecr_repository.app.arn,
      aws_lb.main.arn,
    ],
    var.include_database ? [aws_db_instance.postgres[0].arn] : [],
    var.compute_mode == "ec2" ? [aws_autoscaling_group.ecs[0].arn] : [],
  )
}

output "compute_mode" {
  description = "Selected ECS compute platform"
  value       = var.compute_mode
}

output "ec2_instance_type" {
  description = "Selected EC2 instance type, when EC2 compute is enabled"
  value       = var.compute_mode == "ec2" ? var.ec2_instance_type : null
}

output "repository_url" {
  description = "ECR repository URL for the service"
  value       = aws_ecr_repository.app.repository_url
}

output "ecr_repository_url" {
  description = "ECR repository URL (alias for CI/CD template)"
  value       = aws_ecr_repository.app.repository_url
}

output "ecs_cluster_name" {
  description = "Name of the ECS cluster"
  value       = aws_ecs_cluster.main.name
}

output "ecs_service_name" {
  description = "Name of the ECS service"
  value       = aws_ecs_service.app.name
}

output "ecs_task_definition_family" {
  description = "Family name of the ECS task definition"
  value       = aws_ecs_task_definition.app.family
}

output "s3_bucket_name" {
  description = "Not used by ECS API templates"
  value       = null
}

output "cloudfront_distribution_id" {
  description = "Not used by ECS API templates"
  value       = null
}

output "vpc_id" {
  description = "VPC ID of the provisioned network"
  value       = aws_vpc.main.id
}

output "alb_dns_name" {
  description = "ALB DNS name"
  value       = aws_lb.main.dns_name
}

output "rds_endpoint" {
  description = "RDS PostgreSQL endpoint when database provisioning is enabled"
  value       = var.include_database ? aws_db_instance.postgres[0].endpoint : null
  sensitive   = true
}

output "cloudwatch_log_group" {
  description = "CloudWatch log group name"
  value       = aws_cloudwatch_log_group.ecs.name
}
