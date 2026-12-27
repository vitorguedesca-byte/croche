-- AlterTable
ALTER TABLE `Voucher` ADD COLUMN `convite` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `conviteDescontoCents` INTEGER NOT NULL DEFAULT 2000,
    ADD COLUMN `convitesPorAluna` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `VoucherUso` ADD COLUMN `conviteClientId` INTEGER NULL,
    ADD COLUMN `recompensaCents` INTEGER NULL,
    ADD COLUMN `recompensaComp` VARCHAR(7) NULL,
    ADD COLUMN `recompensaEm` VARCHAR(10) NULL;

-- CreateTable
CREATE TABLE `ConviteAluna` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `codigo` VARCHAR(20) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ConviteAluna_clientId_key`(`clientId`),
    UNIQUE INDEX `ConviteAluna_codigo_key`(`codigo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `VoucherUso_conviteClientId_idx` ON `VoucherUso`(`conviteClientId`);

-- AddForeignKey
ALTER TABLE `ConviteAluna` ADD CONSTRAINT `ConviteAluna_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

