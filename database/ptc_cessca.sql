-- PTC CESSCA Localhost Portal — phpMyAdmin / MySQL Schema
-- Import this file directly in phpMyAdmin (http://localhost/phpmyadmin)

CREATE DATABASE IF NOT EXISTS `ptc_cessca`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ptc_cessca`;

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(64) NOT NULL,
  `username` VARCHAR(80) NOT NULL,
  `email` VARCHAR(160) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(160) NOT NULL,
  `role` ENUM('super_admin', 'admin', 'user') NOT NULL DEFAULT 'user',
  `department` VARCHAR(80) NOT NULL DEFAULT 'All',
  `title` VARCHAR(120) NOT NULL DEFAULT '',
  `student_or_employee_id` VARCHAR(64) NOT NULL DEFAULT '',
  `avatar_url` TEXT NULL,
  `office_hours` VARCHAR(160) NOT NULL DEFAULT '',
  `bio` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `site_settings` (
  `id` TINYINT NOT NULL DEFAULT 1,
  `ptc_banner_url` TEXT NULL,
  `ptc_banner_caption` VARCHAR(255) NOT NULL DEFAULT '',
  `mission_text` TEXT NULL,
  `vision_text` TEXT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(160) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `announcements` (
  `id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `summary` TEXT NOT NULL,
  `body` LONGTEXT NOT NULL,
  `image_url` TEXT NULL,
  `author_id` VARCHAR(64) NOT NULL,
  `author_name` VARCHAR(160) NOT NULL,
  `published_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_announcements_published` (`published_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `appointments` (
  `id` VARCHAR(64) NOT NULL,
  `reference_code` VARCHAR(32) NOT NULL,
  `division` VARCHAR(64) NOT NULL,
  `department` VARCHAR(80) NOT NULL,
  `service_name` VARCHAR(120) NOT NULL,
  `sub_option` VARCHAR(160) NOT NULL DEFAULT '',
  `counselor_name` VARCHAR(120) NOT NULL DEFAULT '',
  `applicant_user_id` VARCHAR(64) NULL,
  `applicant_name` VARCHAR(160) NOT NULL,
  `applicant_email` VARCHAR(160) NOT NULL,
  `student_id` VARCHAR(64) NOT NULL DEFAULT '',
  `preferred_date` VARCHAR(32) NOT NULL DEFAULT '',
  `preferred_time` VARCHAR(32) NOT NULL DEFAULT '',
  `notes` TEXT NULL,
  `attachment_url` TEXT NULL,
  `status` ENUM('Pending', 'Approved', 'Scheduled', 'Completed', 'Declined') NOT NULL DEFAULT 'Pending',
  `admin_notes` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_appointments_ref` (`reference_code`),
  KEY `idx_appointments_dept` (`department`),
  KEY `idx_appointments_user` (`applicant_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `medicines` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `dosage` VARCHAR(80) NOT NULL DEFAULT '',
  `category` VARCHAR(80) NOT NULL DEFAULT '',
  `stock_count` INT NOT NULL DEFAULT 0,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'tablets',
  `notes` TEXT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(160) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `plumage_posts` (
  `id` VARCHAR(64) NOT NULL,
  `post_type` ENUM('Report / News', 'Contribution') NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `content` LONGTEXT NOT NULL,
  `image_url` TEXT NULL,
  `author_id` VARCHAR(64) NULL,
  `author_name` VARCHAR(160) NOT NULL,
  `status` ENUM('Published', 'Pending Review', 'Archived') NOT NULL DEFAULT 'Pending Review',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_plumage_status` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
