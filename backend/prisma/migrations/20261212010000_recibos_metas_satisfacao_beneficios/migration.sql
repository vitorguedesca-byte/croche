-- AlterTable
ALTER TABLE `Invoice` ADD COLUMN `recebidoCents` INTEGER NULL;

-- CreateTable
CREATE TABLE `MetaMensal` (
    `mes` CHAR(7) NOT NULL,
    `faturamento` INTEGER NOT NULL,
    `despesas` INTEGER NULL,
    `atualizadoEm` DATETIME(3) NOT NULL,

    PRIMARY KEY (`mes`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SatisfacaoAluna` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `mes` CHAR(7) NOT NULL,
    `unidade` VARCHAR(191) NOT NULL,
    `nota` INTEGER NOT NULL,
    `comentario` VARCHAR(500) NOT NULL,
    `atualizadoEm` DATETIME(3) NOT NULL,

    INDEX `SatisfacaoAluna_mes_atualizadoEm_idx`(`mes`, `atualizadoEm`),
    UNIQUE INDEX `SatisfacaoAluna_clientId_mes_key`(`clientId`, `mes`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UsoBeneficio` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` INTEGER NOT NULL,
    `parceiroId` INTEGER NOT NULL,
    `unidade` VARCHAR(191) NOT NULL,
    `parceiro` VARCHAR(90) NOT NULL,
    `beneficio` VARCHAR(250) NOT NULL,
    `regras` VARCHAR(500) NOT NULL,
    `consulta` CHAR(64) NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `UsoBeneficio_consulta_key`(`consulta`),
    INDEX `UsoBeneficio_clientId_criadoEm_idx`(`clientId`, `criadoEm`),
    INDEX `UsoBeneficio_criadoEm_idx`(`criadoEm`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
