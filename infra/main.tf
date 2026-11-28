# Terraform configuration for free‑tier resources (GCS bucket)
# ----------------------------------------------------------
# Provider configuration – uses your GCP project ID (set via env var or tfvars)
terraform {
  required_version = ">= 0.13"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 4.0"
    }
  }
}

variable "gcp_project_id" {
  description = "Google Cloud project ID"
  type        = string
}

variable "gcs_bucket_name" {
  description = "Name of the bucket (must be globally unique)"
  type        = string
}

provider "google" {
  project = var.gcp_project_id
  region  = "us-central1"
}

resource "google_storage_bucket" "dsa_bucket" {
  name          = var.gcs_bucket_name
  location      = "US"
  storage_class = "STANDARD"
  uniform_bucket_level_access = true

  # Enable versioning – useful for document revisions
  versioning {
    enabled = true
  }

  # Optional: lifecycle rule to delete objects older than 365 days
  lifecycle_rule {
    condition {
      age = 365
    }
    action {
      type = "Delete"
    }
  }
}

output "bucket_name" {
  value = google_storage_bucket.dsa_bucket.name
}
