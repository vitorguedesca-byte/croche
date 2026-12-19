-- AlterTable
ALTER TABLE `Waitlist` ADD COLUMN `ofertaAte` DATETIME(3) NULL,
    ADD COLUMN `ofertaClientId` INTEGER NULL;

-- CreateTable
CREATE TABLE `FotoPerfilAluna` (
    `clientId` INTEGER NOT NULL,
    `dados` MEDIUMBLOB NOT NULL,
    `mime` VARCHAR(30) NOT NULL,

    PRIMARY KEY (`clientId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FotoPerfilEquipe` (
    `adminId` INTEGER NOT NULL,
    `dados` MEDIUMBLOB NOT NULL,
    `mime` VARCHAR(30) NOT NULL,

    PRIMARY KEY (`adminId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PushDevice` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `endpointHash` CHAR(64) NOT NULL,
    `endpoint` VARCHAR(2048) NOT NULL,
    `publicKey` VARCHAR(90) NOT NULL,
    `auth` VARCHAR(24) NOT NULL,
    `clientId` INTEGER NULL,
    `adminId` INTEGER NULL,
    `sessionVersion` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PushDevice_endpointHash_key`(`endpointHash`),
    INDEX `PushDevice_clientId_idx`(`clientId`),
    INDEX `PushDevice_adminId_idx`(`adminId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PushDelivery` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `deviceId` INTEGER NOT NULL,
    `event` VARCHAR(120) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PushDelivery_createdAt_idx`(`createdAt`),
    UNIQUE INDEX `PushDelivery_deviceId_event_key`(`deviceId`, `event`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ContaFinanceira` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nome` VARCHAR(80) NOT NULL,
    `aberturaEm` CHAR(10) NOT NULL,
    `saldoInicial` INTEGER NOT NULL DEFAULT 0,
    `extratoIdentificador` CHAR(64) NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ContaFinanceira_nome_key`(`nome`),
    UNIQUE INDEX `ContaFinanceira_extratoIdentificador_key`(`extratoIdentificador`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LancamentoFinanceiro` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tipo` VARCHAR(8) NOT NULL,
    `descricao` VARCHAR(180) NOT NULL,
    `contato` VARCHAR(120) NOT NULL,
    `categoria` VARCHAR(70) NOT NULL,
    `unidade` VARCHAR(100) NOT NULL,
    `competencia` CHAR(7) NOT NULL,
    `vencimento` CHAR(10) NOT NULL,
    `centavos` INTEGER NOT NULL,
    `liquidado` INTEGER NOT NULL DEFAULT 0,
    `cancelado` BOOLEAN NOT NULL DEFAULT false,
    `versao` INTEGER NOT NULL DEFAULT 0,
    `chaveFechamento` VARCHAR(30) NULL,
    `criadoPor` VARCHAR(60) NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `LancamentoFinanceiro_chaveFechamento_key`(`chaveFechamento`),
    INDEX `LancamentoFinanceiro_vencimento_cancelado_idx`(`vencimento`, `cancelado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MovimentoFinanceiro` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lancamentoId` INTEGER NULL,
    `contaId` INTEGER NOT NULL,
    `centavos` INTEGER NOT NULL,
    `dia` CHAR(10) NOT NULL,
    `forma` VARCHAR(40) NOT NULL,
    `origem` VARCHAR(60) NULL,
    `origemImportada` BOOLEAN NOT NULL DEFAULT false,
    `referencia` VARCHAR(60) NULL,
    `criadoPor` VARCHAR(60) NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `estornadoEm` DATETIME(3) NULL,
    `estornadoPor` VARCHAR(60) NULL,
    `motivoEstorno` VARCHAR(250) NULL,

    UNIQUE INDEX `MovimentoFinanceiro_origem_key`(`origem`),
    INDEX `MovimentoFinanceiro_contaId_dia_idx`(`contaId`, `dia`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ComprovanteFinanceiro` (
    `movimentoId` INTEGER NOT NULL,
    `mime` VARCHAR(30) NOT NULL,
    `arquivo` LONGBLOB NOT NULL,
    `enviadoPor` VARCHAR(60) NOT NULL,
    `enviadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`movimentoId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LinhaExtrato` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `contaId` INTEGER NOT NULL,
    `chave` CHAR(64) NOT NULL,
    `dia` CHAR(10) NOT NULL,
    `centavos` INTEGER NOT NULL,
    `descricao` VARCHAR(250) NOT NULL,
    `movimentoId` INTEGER NULL,
    `importadoPor` VARCHAR(60) NOT NULL,
    `importadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `conciliadoPor` VARCHAR(60) NULL,
    `conciliadoEm` DATETIME(3) NULL,

    UNIQUE INDEX `LinhaExtrato_movimentoId_key`(`movimentoId`),
    INDEX `LinhaExtrato_contaId_dia_idx`(`contaId`, `dia`),
    UNIQUE INDEX `LinhaExtrato_contaId_chave_key`(`contaId`, `chave`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AulaMinistrada` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slotId` INTEGER NOT NULL,
    `instrutoraId` INTEGER NOT NULL,
    `instrutora` VARCHAR(120) NOT NULL,
    `dia` CHAR(10) NOT NULL,
    `hora` CHAR(5) NOT NULL,
    `unidade` VARCHAR(100) NOT NULL,
    `centavos` INTEGER NOT NULL,
    `anotacao` VARCHAR(250) NOT NULL DEFAULT '',
    `registradoPor` VARCHAR(60) NOT NULL,
    `registradoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lancamentoId` INTEGER NULL,

    INDEX `AulaMinistrada_instrutoraId_dia_idx`(`instrutoraId`, `dia`),
    INDEX `AulaMinistrada_dia_idx`(`dia`),
    UNIQUE INDEX `AulaMinistrada_slotId_instrutoraId_key`(`slotId`, `instrutoraId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClubeBeneficios` (
    `id` INTEGER NOT NULL,
    `ativo` BOOLEAN NOT NULL DEFAULT false,
    `titulo` VARCHAR(90) NOT NULL DEFAULT 'Cartão de benefícios',
    `mime` VARCHAR(30) NULL,
    `arte` LONGBLOB NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ParceiroBeneficio` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ativo` BOOLEAN NOT NULL DEFAULT true,
    `nome` VARCHAR(90) NOT NULL,
    `beneficio` VARCHAR(250) NOT NULL,
    `regras` VARCHAR(500) NOT NULL,
    `instagram` VARCHAR(120) NOT NULL,
    `site` VARCHAR(250) NOT NULL,
    `whatsapp` VARCHAR(15) NOT NULL,
    `logo` MEDIUMBLOB NULL,
    `logoMime` VARCHAR(30) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Waitlist_ofertaClientId_ofertaAte_idx` ON `Waitlist`(`ofertaClientId`, `ofertaAte`);

-- AddForeignKey
ALTER TABLE `FotoPerfilAluna` ADD CONSTRAINT `FotoPerfilAluna_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FotoPerfilEquipe` ADD CONSTRAINT `FotoPerfilEquipe_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `AdminUser`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PushDelivery` ADD CONSTRAINT `PushDelivery_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `PushDevice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MovimentoFinanceiro` ADD CONSTRAINT `MovimentoFinanceiro_lancamentoId_fkey` FOREIGN KEY (`lancamentoId`) REFERENCES `LancamentoFinanceiro`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MovimentoFinanceiro` ADD CONSTRAINT `MovimentoFinanceiro_contaId_fkey` FOREIGN KEY (`contaId`) REFERENCES `ContaFinanceira`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ComprovanteFinanceiro` ADD CONSTRAINT `ComprovanteFinanceiro_movimentoId_fkey` FOREIGN KEY (`movimentoId`) REFERENCES `MovimentoFinanceiro`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LinhaExtrato` ADD CONSTRAINT `LinhaExtrato_contaId_fkey` FOREIGN KEY (`contaId`) REFERENCES `ContaFinanceira`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LinhaExtrato` ADD CONSTRAINT `LinhaExtrato_movimentoId_fkey` FOREIGN KEY (`movimentoId`) REFERENCES `MovimentoFinanceiro`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AulaMinistrada` ADD CONSTRAINT `AulaMinistrada_lancamentoId_fkey` FOREIGN KEY (`lancamentoId`) REFERENCES `LancamentoFinanceiro`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
