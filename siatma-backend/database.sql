CREATE DATABASE IF NOT EXISTS siatma_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE siatma_db;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin', 'guru', 'orangtua') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS classes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  level VARCHAR(80) NOT NULL,
  academic_year VARCHAR(20) NOT NULL DEFAULT '',
  status ENUM('Aktif', 'Draft') NOT NULL DEFAULT 'Aktif',
  teacher_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_classes_name_year (name, academic_year),
  KEY idx_classes_teacher_id (teacher_id),
  CONSTRAINT fk_classes_teacher
    FOREIGN KEY (teacher_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS teacher_profiles (
  user_id BIGINT UNSIGNED NOT NULL,
  nip VARCHAR(50) NOT NULL,
  phone VARCHAR(30) NULL,
  status ENUM('Aktif', 'Tidak Aktif') NOT NULL DEFAULT 'Aktif',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_teacher_profiles_nip (nip),
  CONSTRAINT fk_teacher_profiles_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS students (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nis VARCHAR(50) NOT NULL,
  name VARCHAR(150) NOT NULL,
  class_id BIGINT UNSIGNED NULL,
  parent_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_students_nis (nis),
  KEY idx_students_parent_id (parent_id),
  CONSTRAINT fk_students_parent
    FOREIGN KEY (parent_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  CONSTRAINT fk_students_class
    FOREIGN KEY (class_id) REFERENCES classes (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_profiles (
  student_id BIGINT UNSIGNED NOT NULL,
  nik VARCHAR(16) NULL,
  nickname VARCHAR(100) NULL,
  birth_place VARCHAR(150) NULL,
  birth_date DATE NULL,
  gender VARCHAR(30) NULL,
  address TEXT NULL,
  academic_year VARCHAR(20) NULL,
  status ENUM('Aktif', 'Tidak Aktif') NOT NULL DEFAULT 'Aktif',
  father_name VARCHAR(150) NULL,
  mother_name VARCHAR(150) NULL,
  parent_phone VARCHAR(30) NULL,
  parent_email VARCHAR(255) NULL,
  parent_address TEXT NULL,
  photo MEDIUMTEXT NULL,
  PRIMARY KEY (student_id),
  CONSTRAINT fk_student_profiles_student
    FOREIGN KEY (student_id) REFERENCES students (id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS assessments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  score DECIMAL(5, 2) NOT NULL,
  period VARCHAR(50) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_assessments_student_id (student_id),
  KEY idx_assessments_category_id (category_id),
  CONSTRAINT fk_assessments_student
    FOREIGN KEY (student_id) REFERENCES students (id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS developments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id BIGINT UNSIGNED NOT NULL,
  author_id BIGINT UNSIGNED NULL,
  category VARCHAR(100) NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_developments_student_created (student_id, created_at),
  CONSTRAINT fk_developments_student
    FOREIGN KEY (student_id) REFERENCES students (id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_developments_author
    FOREIGN KEY (author_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attendance (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id BIGINT UNSIGNED NOT NULL,
  `date` DATE NOT NULL,
  status ENUM('hadir', 'sakit', 'izin', 'alpa') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_attendance_student_date (student_id, `date`),
  KEY idx_attendance_date ( `date`),
  CONSTRAINT fk_attendance_student
    FOREIGN KEY (student_id) REFERENCES students (id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  target ENUM('semua', 'guru', 'orang-tua', 'kelas') NOT NULL DEFAULT 'semua',
  class_id BIGINT UNSIGNED NULL,
  publish_date DATE NOT NULL,
  status ENUM('Aktif', 'Draft') NOT NULL DEFAULT 'Aktif',
  author_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_announcements_publish_date (publish_date),
  KEY idx_announcements_class_id (class_id),
  CONSTRAINT fk_announcements_class
    FOREIGN KEY (class_id) REFERENCES classes (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  CONSTRAINT fk_announcements_author
    FOREIGN KEY (author_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(50) NOT NULL,
  setting_value TEXT NOT NULL,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB;
