variable "service_name" {
  description = "Name of the service being provisioned"
  type        = string
}

variable "service_id" {
  description = "UUID of the service (used for tagging and state isolation)"
  type        = string
}

variable "region" {
  description = "AWS region for deployment"
  type        = string
  default     = "ap-south-1"
}

variable "environment" {
  description = "Deployment environment (development, staging, production)"
  type        = string
  default     = "staging"
}

variable "owner_id" {
  description = "Account ID that owns this service"
  type        = string
  default     = null
}

variable "owner_team" {
  description = "Legacy owner variable retained for existing service state during decommission"
  type        = string
  default     = null
}

variable "github_repository" {
  description = "Owner/repository slug used to restrict the deployment role's GitHub OIDC trust"
  type        = string
}

variable "github_owner_id" {
  description = "Immutable numeric GitHub owner ID used in the deployment role OIDC subject"
  type        = number
  default     = null
}

variable "github_repository_id" {
  description = "Immutable numeric GitHub repository ID used in the deployment role OIDC subject"
  type        = number
  default     = null
}

variable "compute_mode" {
  description = "Underlying task compute platform"
  type        = string
  default     = "fargate"
}

variable "ec2_instance_type" {
  description = "EC2 instance type used by the ECS service when compute_mode is ec2"
  type        = string
  default     = "t3.small"
}

variable "requested_vcpu" {
  description = "Requested task CPU in vCPU units"
  type        = number
  default     = 1
}

variable "requested_memory_gib" {
  description = "Requested task memory in GiB"
  type        = number
  default     = 2
}

variable "container_port" {
  description = "Port exposed by the Node.js application container"
  type        = number
  default     = 3000
}

variable "health_check_path" {
  description = "HTTP path probed by the Application Load Balancer"
  type        = string
  default     = "/health"
}

variable "include_database" {
  description = "Whether to provision a private RDS PostgreSQL instance"
  type        = bool
  default     = true
}

variable "tags" {
  description = "Additional tags to apply to all resources"
  type        = map(string)
  default     = {}
}
