terraform {
  required_version = ">= 1.6"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  zone    = var.zone
  region  = local.region
}

locals {
  region = regex("^(.+)-[a-z]$", var.zone)[0]
}

resource "google_compute_network" "app" {
  name                    = "${var.name}-network"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "app" {
  name          = "${var.name}-subnet"
  ip_cidr_range = "10.70.0.0/24"
  network       = google_compute_network.app.id
  region        = local.region
}

resource "google_service_account" "vm" {
  account_id   = "${var.name}-vm"
  display_name = "${var.name} VM (no project roles)"
}

resource "google_compute_firewall" "web" {
  name                    = "${var.name}-web"
  network                 = google_compute_network.app.id
  source_ranges           = ["0.0.0.0/0"]
  target_service_accounts = [google_service_account.vm.email]
  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }
  allow {
    protocol = "udp"
    ports    = ["443"]
  }
}

resource "google_compute_firewall" "ssh" {
  name                    = "${var.name}-iap-ssh"
  network                 = google_compute_network.app.id
  source_ranges           = ["35.235.240.0/20"]
  target_service_accounts = [google_service_account.vm.email]
  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

resource "google_compute_address" "app" {
  name   = "${var.name}-ip"
  region = local.region
}

resource "google_compute_disk" "postgres" {
  name = "${var.name}-postgres"
  type = "pd-balanced"
  size = var.postgres_disk_gb
  zone = var.zone

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_compute_instance" "app" {
  name         = var.name
  machine_type = var.machine_type
  zone         = var.zone

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-12"
      size  = 20
      type  = "pd-balanced"
    }
  }
  attached_disk {
    source      = google_compute_disk.postgres.id
    device_name = "saas-postgres"
  }
  network_interface {
    subnetwork = google_compute_subnetwork.app.id
    access_config {
      nat_ip = google_compute_address.app.address
    }
  }
  service_account {
    email  = google_service_account.vm.email
    scopes = ["cloud-platform"]
  }
  metadata = {
    enable-oslogin = "TRUE"
    startup-script = file("${path.module}/startup.sh")
  }
  shielded_instance_config {
    enable_secure_boot = true
  }
}

output "public_ip" {
  value = google_compute_address.app.address
}

output "dns_record" {
  value = { type = "A", name = var.domain, value = google_compute_address.app.address }
}

output "vm_name" {
  value = google_compute_instance.app.name
}
