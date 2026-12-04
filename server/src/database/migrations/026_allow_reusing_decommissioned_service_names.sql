-- Allow reusing names of decommissioned services for new services while
-- keeping active/pending/provisioning/failed names unique per owner or team.
DROP INDEX IF EXISTS uq_services_owner_name_personal;
CREATE UNIQUE INDEX uq_services_owner_name_personal
  ON services (owner_id, name)
  WHERE team_id IS NULL AND status <> 'decommissioned';

ALTER TABLE services
  DROP CONSTRAINT IF EXISTS uq_services_name_team;

DROP INDEX IF EXISTS uq_services_name_team_active;
CREATE UNIQUE INDEX uq_services_name_team_active
  ON services (name, team_id)
  WHERE team_id IS NOT NULL AND status <> 'decommissioned';
