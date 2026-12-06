-- Reserva directa: la admisión ya no serializa todas las solicitudes del sistema
-- sobre la fila única "AdmissionSequence". El número de admisión solo ordena el
-- historial y se obtiene de una secuencia; el cupo se decide bajo el lock del grupo.
-- La tabla anterior se conserva (sin uso) para no reescribir historia ni triggers.
CREATE SEQUENCE "ReservationRequest_admissionSequence_seq" AS BIGINT MINVALUE 1 NO CYCLE;
SELECT setval('"ReservationRequest_admissionSequence_seq"', GREATEST(
  (SELECT "nextSequence" FROM "AdmissionSequence" WHERE id=1),
  COALESCE((SELECT max("admissionSequence")+1 FROM "ReservationRequest"),1)), false);
