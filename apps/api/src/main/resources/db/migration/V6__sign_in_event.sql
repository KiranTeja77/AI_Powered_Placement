-- One row per successful password sign-in. Feeds the admin sign-in activity chart; holds no
-- credentials, IP addresses or device details.
CREATE TABLE sign_in_event (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id      uuid        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    signed_in_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_sign_in_event_time ON sign_in_event (signed_in_at);
