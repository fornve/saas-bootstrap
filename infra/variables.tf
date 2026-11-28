variable "project_id" {
  type        = string
  description = "Google Cloud project ID with billing and required APIs enabled."
}

variable "zone" {
  type    = string
  default = "europe-central2-a"
}

variable "name" {
  type    = string
  default = "saas-bootstrap"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,24}[a-z0-9]$", var.name))
    error_message = "Use 4–26 lowercase characters, digits or hyphens; start with a letter and end with a letter or digit."
  }
}

variable "machine_type" {
  type    = string
  default = "e2-small"
}

variable "domain" {
  type        = string
  description = "Public DNS hostname for Caddy TLS; create the resulting A record separately."
}

variable "postgres_disk_gb" {
  type    = number
  default = 20
}
