ALTER TABLE `office_settings` ADD `tracked_employee_id` text REFERENCES employee(id) ON DELETE SET NULL;
