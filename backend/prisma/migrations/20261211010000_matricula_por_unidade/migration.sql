-- Os índices são não exclusivos para manter fichas históricas intactas.
ALTER TABLE Client ADD INDEX Client_cpf_unit_idx (cpf, unit);
ALTER TABLE Booking ADD COLUMN clientId INTEGER NULL, ADD INDEX Booking_clientId_idx (clientId);

-- Vincula reservas antigas com nome e telefone normalizado correspondentes.
-- Se houver correspondência em duas unidades, prevalece a unidade da aula.
-- Empates permanecem sem vínculo para evitar escolher uma ficha por aproximação.
UPDATE Booking b
JOIN (
  SELECT bookingId,
         CASE WHEN COUNT(CASE WHEN sameUnit THEN 1 END) = 1
                THEN MAX(CASE WHEN sameUnit THEN clientId END)
              WHEN COUNT(*) = 1 THEN MAX(clientId)
         END AS clientId
  FROM (
    SELECT old.id AS bookingId, c.id AS clientId, c.unit = old.unit AS sameUnit
    FROM Booking old
    JOIN Client c ON c.name = old.clientName
    WHERE old.clientId IS NULL
      AND REGEXP_REPLACE(COALESCE(old.phone, ''), '[^0-9]', '') REGEXP '^(55)?[0-9]{10,11}$'
      AND REGEXP_REPLACE(REGEXP_REPLACE(c.phone, '[^0-9]', ''), '^55([0-9]{10,11})$', '$1') =
          REGEXP_REPLACE(REGEXP_REPLACE(old.phone, '[^0-9]', ''), '^55([0-9]{10,11})$', '$1')
  ) candidates
  GROUP BY bookingId
) owner ON owner.bookingId = b.id AND owner.clientId IS NOT NULL
SET b.clientId = owner.clientId
WHERE b.clientId IS NULL;
