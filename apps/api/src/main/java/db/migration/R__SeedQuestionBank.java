package db.migration;

import java.io.IOException;
import java.io.InputStream;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.CRC32;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Loads the starter question bank (about 150 questions written for this project) from
 * {@code /seed/questions.json}. It is a repeatable migration whose checksum comes from that file: add
 * questions to the file and the next start inserts them; change one and it is updated.
 *
 * <p>The seed key is permanent. A question is never removed from here, because a test may already
 * contain it, so taking a key out of the file leaves the question in the database.
 */
public class R__SeedQuestionBank extends BaseJavaMigration {

    static final String FILE = "/seed/questions.json";

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    @Override
    public Integer getChecksum() {
        CRC32 crc = new CRC32();
        crc.update(read());
        return (int) crc.getValue();
    }

    @Override
    public void migrate(Context context) throws Exception {
        Connection connection = context.getConnection();
        JsonNode root = MAPPER.readTree(read());
        String sql = """
                INSERT INTO question (seed_key, type, text, topic, department_id, difficulty, marks, explanation,
                    options, numeric_answer, tolerance, accepted_answers, status, source)
                VALUES (?, ?, ?, ?, (SELECT id FROM department WHERE code = ?), ?, ?, ?, ?::jsonb, ?, ?, ?::jsonb,
                    'approved', 'seed')
                ON CONFLICT (seed_key) DO UPDATE SET type = EXCLUDED.type, text = EXCLUDED.text,
                    topic = EXCLUDED.topic, department_id = EXCLUDED.department_id,
                    difficulty = EXCLUDED.difficulty, marks = EXCLUDED.marks, explanation = EXCLUDED.explanation,
                    options = EXCLUDED.options, numeric_answer = EXCLUDED.numeric_answer,
                    tolerance = EXCLUDED.tolerance, accepted_answers = EXCLUDED.accepted_answers,
                    updated_at = now()
                """;
        try (PreparedStatement insert = connection.prepareStatement(sql)) {
            for (JsonNode q : root.get("questions")) {
                insert.setString(1, q.get("key").asString());
                insert.setString(2, q.get("type").asString());
                insert.setString(3, q.get("text").asString());
                insert.setString(4, q.get("topic").asString());
                insert.setString(5, q.hasNonNull("department") ? q.get("department").asString() : null);
                insert.setString(6, q.get("difficulty").asString());
                insert.setBigDecimal(7, q.get("marks").decimalValue());
                insert.setString(8, q.get("explanation").asString());
                insert.setString(9, q.has("options") ? MAPPER.writeValueAsString(q.get("options")) : null);
                insert.setBigDecimal(10, q.has("numericAnswer") ? q.get("numericAnswer").decimalValue() : null);
                insert.setBigDecimal(11, q.has("tolerance") ? q.get("tolerance").decimalValue() : null);
                List<String> accepted = new ArrayList<>();
                if (q.has("acceptedAnswers")) {
                    q.get("acceptedAnswers").forEach(a -> accepted.add(a.asString()));
                }
                insert.setString(12, q.has("acceptedAnswers") ? MAPPER.writeValueAsString(accepted) : null);
                insert.addBatch();
            }
            insert.executeBatch();
        }
    }

    private static byte[] read() {
        try (InputStream in = R__SeedQuestionBank.class.getResourceAsStream(FILE)) {
            if (in == null) {
                throw new IllegalStateException("Missing " + FILE + " on the classpath");
            }
            return in.readAllBytes();
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read " + FILE, e);
        }
    }
}
