package com.placewise.api.coding;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The code a student starts from. Every problem reads standard input and writes standard output, so the
 * starting point is the same shape for all of them: read the input, leave room to solve it.
 */
public final class StarterCode {

    private StarterCode() {}

    public static Map<String, String> all() {
        Map<String, String> code = new LinkedHashMap<>();
        code.put("python", """
                import sys


                def main():
                    data = sys.stdin.read().split()
                    # Read the input described in the problem, then print the answer.


                main()
                """);
        code.put("java", """
                import java.util.*;

                public class Main {
                    public static void main(String[] args) {
                        Scanner in = new Scanner(System.in);
                        // Read the input described in the problem, then print the answer.
                    }
                }
                """);
        code.put("cpp", """
                #include <bits/stdc++.h>
                using namespace std;

                int main() {
                    ios::sync_with_stdio(false);
                    cin.tie(nullptr);
                    // Read the input described in the problem, then print the answer.
                    return 0;
                }
                """);
        code.put("javascript", """
                const data = require('fs').readFileSync(0, 'utf8').split(/\\s+/).filter(Boolean);
                // Read the input described in the problem, then print the answer.
                """);
        return code;
    }
}
