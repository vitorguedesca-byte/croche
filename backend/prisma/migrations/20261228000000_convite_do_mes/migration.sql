-- AlterTable
ALTER TABLE `ConviteAluna` ADD COLUMN `mes` VARCHAR(7) NULL,
    ADD COLUMN `validoAte` VARCHAR(10) NULL;

-- AlterTable
ALTER TABLE `VoucherUso` ADD COLUMN `conviteCodigo` VARCHAR(20) NULL;

