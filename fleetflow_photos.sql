-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: localhost
-- Generation Time: Dec 03, 2026 at 09:44 AM
-- Server version: 10.4.28-MariaDB
-- PHP Version: 8.0.28

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `fleetflow_photos`
--

-- --------------------------------------------------------

--
-- Table structure for table `fuel_logs`
--

CREATE TABLE `fuel_logs` (
  `id` int(11) NOT NULL,
  `device_id` int(11) NOT NULL,
  `driver_name` varchar(150) DEFAULT NULL,
  `date` varchar(30) DEFAULT NULL,
  `fuel_amount` double DEFAULT NULL,
  `cost` double DEFAULT NULL,
  `odometer` double DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `fuel_logs`
--

INSERT INTO `fuel_logs` (`id`, `device_id`, `driver_name`, `date`, `fuel_amount`, `cost`, `odometer`, `created_at`, `updated_at`) VALUES
(1, 5, 'Mark', '2026-12-03', 88, 80, 6, '2026-12-03 08:31:30.289', '2026-12-03 08:31:30.289'),
(2, 21, 'check', '2026-12-03', 3456, 800, 4567, '2026-12-03 08:34:26.809', '2026-12-03 08:34:26.809');

-- --------------------------------------------------------

--
-- Table structure for table `insurance_documents`
--

CREATE TABLE `insurance_documents` (
  `id` int(11) NOT NULL,
  `device_id` int(11) NOT NULL,
  `filename` varchar(255) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `size` int(11) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `insurance_documents`
--

INSERT INTO `insurance_documents` (`id`, `device_id`, `filename`, `original_name`, `file_path`, `mime_type`, `size`, `created_at`) VALUES
(1, 10, '1796279948476-c6381d6bea0c4ca530e55339bcfcdbd1.jpeg', 'download.jpeg', '/uploads/insurance/10/1796279948476-c6381d6bea0c4ca530e55339bcfcdbd1.jpeg', 'image/jpeg', 6484, '2026-12-03 06:39:08.479');

-- --------------------------------------------------------

--
-- Table structure for table `keuring_records`
--

CREATE TABLE `keuring_records` (
  `id` int(11) NOT NULL,
  `device_id` int(11) NOT NULL,
  `certificate_id` varchar(150) NOT NULL,
  `last_inspection_date` varchar(30) DEFAULT NULL,
  `expiry_date` varchar(30) NOT NULL,
  `station` varchar(200) NOT NULL,
  `result` varchar(50) NOT NULL DEFAULT 'passed',
  `inspector_name` varchar(150) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `attachment_path` varchar(512) DEFAULT NULL,
  `attachment_name` varchar(255) DEFAULT NULL,
  `attachment_mime` varchar(100) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `keuring_records`
--

INSERT INTO `keuring_records` (`id`, `device_id`, `certificate_id`, `last_inspection_date`, `expiry_date`, `station`, `result`, `inspector_name`, `notes`, `attachment_path`, `attachment_name`, `attachment_mime`, `created_at`, `updated_at`) VALUES
(2, 21, 'fwfwxe', '2026-12-01', '2026-12-31', 'ewfdxwxe', 'conditional', NULL, 'teqyqeq', '/uploads/keuring/21/1796281679825-a6be93f9524a9c372b61e6d4fda75736.jpeg', 'download.jpeg', 'image/jpeg', '2026-12-03 07:07:59.873', '2026-12-03 07:08:48.715');

-- --------------------------------------------------------

--
-- Table structure for table `maintenance_logs`
--

CREATE TABLE `maintenance_logs` (
  `id` int(11) NOT NULL,
  `device_id` int(11) NOT NULL,
  `service_type` varchar(200) DEFAULT NULL,
  `cost` double DEFAULT NULL,
  `date` varchar(30) DEFAULT NULL,
  `provider` varchar(200) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'scheduled',
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `maintenance_logs`
--

INSERT INTO `maintenance_logs` (`id`, `device_id`, `service_type`, `cost`, `date`, `provider`, `status`, `notes`, `created_at`, `updated_at`) VALUES
(1, 20, 'fwwfwe', 200, '2026-12-03', 'eddwe', 'completed', 'dvsd', '2026-12-03 07:10:03.292', '2026-12-03 07:10:10.330');

-- --------------------------------------------------------

--
-- Table structure for table `vehicle_details`
--

CREATE TABLE `vehicle_details` (
  `id` int(11) NOT NULL,
  `device_id` int(11) NOT NULL,
  `plate_number` varchar(100) DEFAULT NULL,
  `brand` varchar(100) DEFAULT NULL,
  `model_build` varchar(150) DEFAULT NULL,
  `year` int(11) DEFAULT NULL,
  `color` varchar(50) DEFAULT NULL,
  `vin` varchar(100) DEFAULT NULL,
  `engine_no` varchar(100) DEFAULT NULL,
  `tank_size_l` double DEFAULT NULL,
  `assigned_driver` varchar(150) DEFAULT NULL,
  `purchase_date` varchar(30) DEFAULT NULL,
  `current_reading` double DEFAULT NULL,
  `fuel_type` varchar(50) DEFAULT NULL,
  `service_tracked_by` varchar(30) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `vehicle_details`
--

INSERT INTO `vehicle_details` (`id`, `device_id`, `plate_number`, `brand`, `model_build`, `year`, `color`, `vin`, `engine_no`, `tank_size_l`, `assigned_driver`, `purchase_date`, `current_reading`, `fuel_type`, `service_tracked_by`, `notes`, `created_at`, `updated_at`) VALUES
(1, 19, '1234567', 'honda', '2345', 2024, 'white', '123456712345', '1234567890', 80, 'sds', '2026-12-01', 12345, 'Diesel', 'km', 'fsdfd', '2026-12-03 06:19:33.840', '2026-12-03 06:19:33.840'),
(2, 20, '4rdwre', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Diesel', 'km', 'fcvhg', '2026-12-03 06:20:48.982', '2026-12-03 06:21:25.155'),
(3, 21, '2345678', 'dewd', 'wxw', 2024, 'xwe', '12345678', '1234567', 332, 'check', '2026-12-01', 23, 'Diesel', 'km', 'cdsef', '2026-12-03 07:07:59.871', '2026-12-03 07:07:59.871');

-- --------------------------------------------------------

--
-- Table structure for table `vehicle_insurances`
--

CREATE TABLE `vehicle_insurances` (
  `id` int(11) NOT NULL,
  `device_id` int(11) NOT NULL,
  `policy_provider` varchar(200) DEFAULT NULL,
  `coverage_limit` varchar(100) DEFAULT NULL,
  `policy_number` varchar(100) DEFAULT NULL,
  `expiry_date` varchar(30) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `vehicle_insurances`
--

INSERT INTO `vehicle_insurances` (`id`, `device_id`, `policy_provider`, `coverage_limit`, `policy_number`, `expiry_date`, `notes`, `created_at`, `updated_at`) VALUES
(1, 19, NULL, NULL, NULL, '2026-12-31', NULL, '2026-12-03 06:19:33.844', '2026-12-03 06:19:33.844'),
(2, 10, 'daskndan', '1234567', '12345678', '2027-12-31', 'dasdasd', '2026-12-03 06:39:08.281', '2026-12-03 06:39:46.139'),
(3, 2, NULL, NULL, NULL, '2027-12-03', NULL, '2026-12-03 07:04:55.370', '2026-12-03 07:04:55.370'),
(4, 21, 'ffsdfwe', '2000', '31dr3d34d3', '2027-02-28', 'efeww', '2026-12-03 07:07:59.876', '2026-12-03 07:07:59.876');

-- --------------------------------------------------------

--
-- Table structure for table `vehicle_photos`
--

CREATE TABLE `vehicle_photos` (
  `id` int(11) NOT NULL,
  `device_id` int(11) NOT NULL,
  `filename` varchar(255) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `size` int(11) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `vehicle_photos`
--

INSERT INTO `vehicle_photos` (`id`, `device_id`, `filename`, `original_name`, `file_path`, `mime_type`, `size`, `created_at`) VALUES
(4, 16, '1793104440279-a1da1b9045c1e848ec44ceacff37c267.png', '8328587A-DDF9-4AC9-80A0-4A809EA2E8F3.PNG', 'vehicles/16/1793104440279-a1da1b9045c1e848ec44ceacff37c267.png', 'image/png', 1412579, '2026-10-27 12:34:00.317'),
(5, 16, '1793104440312-29c86c1f854e97272d91059340b65da6.jpeg', 'download.jpeg', 'vehicles/16/1793104440312-29c86c1f854e97272d91059340b65da6.jpeg', 'image/jpeg', 6484, '2026-10-27 12:34:00.324'),
(10, 19, '1796278773894-5d8afc33e8b639305d4cfa22d6f9ad53.jpeg', 'download.jpeg', 'vehicles/19/1796278773894-5d8afc33e8b639305d4cfa22d6f9ad53.jpeg', 'image/jpeg', 6484, '2026-12-03 06:19:33.920'),
(11, 20, '1796278849069-345726b67d3ee1ecfa76b507b48f0100.jpeg', 'download.jpeg', 'vehicles/20/1796278849069-345726b67d3ee1ecfa76b507b48f0100.jpeg', 'image/jpeg', 6484, '2026-12-03 06:20:49.076');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `fuel_logs`
--
ALTER TABLE `fuel_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fuel_logs_device_id_idx` (`device_id`);

--
-- Indexes for table `insurance_documents`
--
ALTER TABLE `insurance_documents`
  ADD PRIMARY KEY (`id`),
  ADD KEY `insurance_documents_device_id_idx` (`device_id`);

--
-- Indexes for table `keuring_records`
--
ALTER TABLE `keuring_records`
  ADD PRIMARY KEY (`id`),
  ADD KEY `keuring_records_device_id_idx` (`device_id`);

--
-- Indexes for table `maintenance_logs`
--
ALTER TABLE `maintenance_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `maintenance_logs_device_id_idx` (`device_id`);

--
-- Indexes for table `vehicle_details`
--
ALTER TABLE `vehicle_details`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `vehicle_details_device_id_key` (`device_id`);

--
-- Indexes for table `vehicle_insurances`
--
ALTER TABLE `vehicle_insurances`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `vehicle_insurances_device_id_key` (`device_id`);

--
-- Indexes for table `vehicle_photos`
--
ALTER TABLE `vehicle_photos`
  ADD PRIMARY KEY (`id`),
  ADD KEY `vehicle_photos_device_id_idx` (`device_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `fuel_logs`
--
ALTER TABLE `fuel_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `insurance_documents`
--
ALTER TABLE `insurance_documents`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `keuring_records`
--
ALTER TABLE `keuring_records`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `maintenance_logs`
--
ALTER TABLE `maintenance_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `vehicle_details`
--
ALTER TABLE `vehicle_details`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `vehicle_insurances`
--
ALTER TABLE `vehicle_insurances`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `vehicle_photos`
--
ALTER TABLE `vehicle_photos`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=12;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
