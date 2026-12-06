# Static Frontend Module
# Provisions a static website hosting stack on Amazon S3 Static Website Hosting

data "aws_caller_identity" "current" {}

locals {
  owner_id     = coalesce(var.owner_id, var.owner_team)
  service_slug = "${trim(substr(replace(lower(var.service_name), "/[^a-z0-9-]/", "-"), 0, 14), "-")}-${substr(replace(var.service_id, "-", ""), 0, 8)}"
  github_oidc_subject = var.github_owner_id == null || var.github_repository_id == null ? "repo:${var.github_repository}:ref:refs/heads/main" : format(
    "repo:%s@%s/%s@%s:ref:refs/heads/main",
    split("/", var.github_repository)[0],
    var.github_owner_id,
    split("/", var.github_repository)[1],
    var.github_repository_id
  )
  environment_profiles = {
    development = {
      s3_versioning_status = "Suspended"
    }
    staging = {
      s3_versioning_status = "Enabled"
    }
    production = {
      s3_versioning_status = "Enabled"
    }
  }
  env_profile = lookup(local.environment_profiles, var.environment, local.environment_profiles["development"])
  tags = merge(var.tags, {
    "forge:service-id"  = var.service_id
    "forge:user-id"     = local.owner_id
    "forge:template-id" = lookup(var.tags, "forge:template-id", "static-frontend")
    Environment         = var.environment
    ManagedBy           = "scape"
  })
}

# 1. S3 Bucket for static website files
resource "aws_s3_bucket" "website" {
  bucket        = "scape-frontend-${var.service_id}"
  force_destroy = true
  tags          = local.tags
}

resource "aws_s3_bucket_public_access_block" "website" {
  bucket = aws_s3_bucket.website.id

  block_public_acls       = true
  ignore_public_acls      = true
  block_public_policy     = false
  restrict_public_buckets = false
}

resource "aws_s3_bucket_ownership_controls" "website" {
  bucket = aws_s3_bucket.website.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "website" {
  bucket = aws_s3_bucket.website.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "website" {
  bucket = aws_s3_bucket.website.id
  versioning_configuration {
    status = local.env_profile.s3_versioning_status
  }
}

# 2. Static Website Hosting configuration (index.html + SPA fallback)
resource "aws_s3_bucket_website_configuration" "website" {
  bucket = aws_s3_bucket.website.id

  index_document {
    suffix = "index.html"
  }

  error_document {
    key = "index.html"
  }
}

# 3. Public read-only bucket policy required for S3 static website endpoints
data "aws_iam_policy_document" "s3_policy" {
  statement {
    sid       = "PublicReadStaticWebsite"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.website.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }
  }
}

resource "aws_s3_bucket_policy" "website" {
  bucket     = aws_s3_bucket.website.id
  policy     = data.aws_iam_policy_document.s3_policy.json
  depends_on = [aws_s3_bucket_public_access_block.website]
}

# 4. Scoped GitHub Actions OIDC deploy role (S3 sync only)
resource "aws_iam_role" "github_deploy" {
  name = "${local.service_slug}-github-deploy"
  path = "/scape/services/"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRoleWithWebIdentity"
      Effect    = "Allow"
      Principal = { Federated = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:oidc-provider/token.actions.githubusercontent.com" }
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = distinct([
            "repo:${var.github_repository}:ref:refs/heads/main",
            local.github_oidc_subject,
          ])
        }
      }
    }]
  })
  tags = local.tags
}

resource "aws_iam_role_policy" "github_deploy" {
  name = "${local.service_slug}-github-deploy"
  role = aws_iam_role.github_deploy.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:ListBucket"]
        Resource = aws_s3_bucket.website.arn
      },
      {
        Effect   = "Allow"
        Action   = ["s3:AbortMultipartUpload", "s3:DeleteObject", "s3:PutObject"]
        Resource = "${aws_s3_bucket.website.arn}/*"
      }
    ]
  })
}
