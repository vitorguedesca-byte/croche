-- Madrinha de turma (Vitor, 30/11/2026). Só adições.
-- A admin escolhe a madrinha entre as alunas; todo mês o sistema dá a cada
-- madrinha ativa 1 aula de presente (AulaPresente comum). MadrinhaEnvio guarda
-- o presente de cada mês, e a chave (aluna, mês) impede dar dois no mesmo mês.
CREATE TABLE `Madrinha` (
  `id`          INTEGER      NOT NULL AUTO_INCREMENT,
  `clientId`    INTEGER      NOT NULL,
  `turma`       VARCHAR(120) NULL,
  `obs`         VARCHAR(200) NULL,
  `ativa`       BOOLEAN      NOT NULL DEFAULT true,
  `desde`       VARCHAR(10)  NOT NULL,
  `encerradaEm` VARCHAR(10)  NULL,
  `criadoPor`   VARCHAR(60)  NULL,
  `createdAt`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `Madrinha_clientId_key` (`clientId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MadrinhaEnvio` (
  `id`          INTEGER     NOT NULL AUTO_INCREMENT,
  `madrinhaId`  INTEGER     NOT NULL,
  `clientId`    INTEGER     NOT NULL,
  `competencia` VARCHAR(7)  NOT NULL,
  `presenteId`  INTEGER     NULL,
  `createdAt`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `MadrinhaEnvio_clientId_competencia_key` (`clientId`, `competencia`),
  INDEX `MadrinhaEnvio_madrinhaId_idx` (`madrinhaId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Madrinha`
  ADD CONSTRAINT `Madrinha_clientId_fkey`
  FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `MadrinhaEnvio`
  ADD CONSTRAINT `MadrinhaEnvio_madrinhaId_fkey`
  FOREIGN KEY (`madrinhaId`) REFERENCES `Madrinha`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `MadrinhaEnvio`
  ADD CONSTRAINT `MadrinhaEnvio_clientId_fkey`
  FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
