-- AlterTable
ALTER TABLE `LancamentoFinanceiro` ADD COLUMN `parcela` INTEGER NULL,
    ADD COLUMN `parcelas` INTEGER NULL,
    ADD COLUMN `serie` CHAR(36) NULL;

-- CreateTable
CREATE TABLE `RegistroCroche` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `autorId` INTEGER NULL,
    `autor` VARCHAR(120) NOT NULL,
    `tipo` VARCHAR(12) NOT NULL,
    `titulo` VARCHAR(100) NOT NULL,
    `detalhe` VARCHAR(600) NOT NULL,
    `dia` CHAR(10) NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizadoEm` DATETIME(3) NOT NULL,

    INDEX `RegistroCroche_clientId_tipo_dia_idx`(`clientId`, `tipo`, `dia`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `LancamentoFinanceiro_serie_parcela_key` ON `LancamentoFinanceiro`(`serie`, `parcela`);

-- AddForeignKey
ALTER TABLE `RegistroCroche` ADD CONSTRAINT `RegistroCroche_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
