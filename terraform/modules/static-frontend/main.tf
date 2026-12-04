# Static Frontend Module
# Provisions a static website hosting stack on AWS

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
      cf_default_ttl       = 60
      cf_max_ttl           = 300
    }
    staging = {
      s3_versioning_status = "Enabled"
      cf_default_ttl       = 300
      cf_max_ttl           = 3600
    }
    production = {
      s3_versioning_status = "Enabled"
      cf_default_ttl       = 3600
      cf_max_ttl           = 86400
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

# 1. S3 Bucket for static files
resource "aws_s3_bucket" "website" {
  bucket        = "scape-frontend-${var.service_id}"
  force_destroy = true
  tags          = local.tags
}

resource "aws_s3_bucket_public_access_block" "website" {
  bucket = aws_s3_bucket.website.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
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

# 2. CloudFront Origin Access Identity
resource "aws_cloudfront_origin_access_identity" "oai" {
  comment = "OAI for ${local.service_slug}"
}

# 3. S3 Bucket Policy (Allow CloudFront OAI to read objects)
data "aws_iam_policy_document" "s3_policy" {
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.website.arn}/*"]

    principals {
      type        = "AWS"
      identifiers = [aws_cloudfront_origin_access_identity.oai.iam_arn]
    }
  }
}

resource "aws_s3_bucket_policy" "website" {
  bucket = aws_s3_bucket.website.id
  policy = data.aws_iam_policy_document.s3_policy.json
}

# 4. CloudFront Distribution
resource "aws_cloudfront_distribution" "cdn" {
  origin {
    domain_name = aws_s3_bucket.website.bucket_regional_domain_name
    origin_id   = "S3-${aws_s3_bucket.website.id}"

    s3_origin_config {
      origin_access_identity = aws_cloudfront_origin_access_identity.oai.cloudfront_access_identity_path
    }
  }

  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"

  default_cache_behavior {
    allowed_methods  = ["GET", "HEAD", "OPTIONS"]
    cached_methods   = ["GET", "HEAD"]
    target_origin_id = "S3-${aws_s3_bucket.website.id}"

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }

    viewer_protocol_policy = "redirect-to-https"
    min_ttl                = 0
    default_ttl            = local.env_profile.cf_default_ttl
    max_ttl                = local.env_profile.cf_max_ttl
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = local.tags
}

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
      },
      {
        Effect   = "Allow"
        Action   = ["cloudfront:CreateInvalidation"]
        Resource = aws_cloudfront_distribution.cdn.arn
      }
    ]
  })
}
