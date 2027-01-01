package db.migration;

import java.io.IOException;
import java.io.InputStream;
import java.sql.Array;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.zip.CRC32;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Loads the starter coding problems (about 40, written for this project) from
 * {@code /seed/coding_problems.json}. It is a repeatable migration whose checksum comes from that
 * file: add a problem and the next start inserts it; change one and it is updated, with its tests
 * replaced. A student's submissions stay, because they point at the problem and not at a test.
 *
 * <p>The seed key is permanent. Taking a key out of the file leaves the problem in the database.
 */
public class R__SeedCodingProblems extends BaseJavaMigration {

    static final String FILE = "/seed/coding_problems.json";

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
        // Every problem starts from the same read-the-input template, so the file does not repeat it.
        String upsert = """
                INSERT INTO coding_problem (seed_key, title, statement, constraints, difficulty, topics,
                    starter_code, similar_url, status)
                VALUES (?, ?, ?, ?, ?, ?, ?::jsonb, ?, 'published')
                ON CONFLICT (seed_key) DO UPDATE SET title = EXCLUDED.title, statement = EXCLUDED.statement,
                    constraints = EXCLUDED.constraints, difficulty = EXCLUDED.difficulty,
                    topics = EXCLUDED.topics, starter_code = EXCLUDED.starter_code,
                    similar_url = EXCLUDED.similar_url, updated_at = now()
                RETURNING id
                """;
        try (PreparedStatement problem = connection.prepareStatement(upsert);
                PreparedStatement clear = connection.prepareStatement("DELETE FROM coding_test WHERE problem_id = ?");
                PreparedStatement test = connection.prepareStatement("""
                        INSERT INTO coding_test (problem_id, position, sample, input, expected_output, explanation)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """)) {
            for (JsonNode p : root.get("problems")) {
                List<String> topics = new ArrayList<>();
                p.get("topics").forEach(t -> topics.add(t.asString()));
                Array topicArray = connection.createArrayOf("text", topics.toArray());
                problem.setString(1, p.get("key").asString());
                problem.setString(2, p.get("title").asString());
                problem.setString(3, p.get("statement").asString());
                problem.setString(4, p.get("constraints").asString());
                problem.setString(5, p.get("difficulty").asString());
                problem.setArray(6, topicArray);
                problem.setString(7, MAPPER.writeValueAsString(com.placewise.api.coding.StarterCode.all()));
                problem.setString(8, p.hasNonNull("similarUrl") ? p.get("similarUrl").asString() : null);
                UUID id;
                try (ResultSet rs = problem.executeQuery()) {
                    rs.next();
                    id = rs.getObject(1, UUID.class);
                }
                clear.setObject(1, id);
                clear.executeUpdate();
                int position = 1;
                for (JsonNode t : p.get("tests")) {
                    test.setObject(1, id);
                    test.setInt(2, position++);
                    test.setBoolean(3, t.get("sample").asBoolean());
                    test.setString(4, t.get("input").asString());
                    test.setString(5, t.get("output").asString());
                    test.setString(6, t.hasNonNull("explanation") ? t.get("explanation").asString() : null);
                    test.addBatch();
                }
                test.executeBatch();
            }
        }
    }

    private static byte[] read() {
        try (InputStream in = R__SeedCodingProblems.class.getResourceAsStream(FILE)) {
            if (in == null) {
                throw new IllegalStateException("Missing " + FILE + " on the classpath");
            }
            return in.readAllBytes();
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read " + FILE, e);
        }
    }
}
