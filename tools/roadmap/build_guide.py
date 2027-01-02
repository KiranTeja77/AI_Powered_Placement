"""Builds the roadmap's curated guide: hours, prerequisites and free resources per skill.

    python tools/roadmap/build_guide.py

Writes apps/api/src/main/resources/roadmap/skill_guide.json and docs/roadmap-resources.md. Every skill id
is checked against the taxonomy. Links are plain links to free official or public material: nothing is
copied or fetched. They were written from memory, not opened, so docs/roadmap-resources.md lists every one
for a person to check by hand.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TAXONOMY = ROOT / "apps/ai-service/data/skills_taxonomy.json"
OUT = ROOT / "apps/api/src/main/resources/roadmap/skill_guide.json"
DOC = ROOT / "docs/roadmap-resources.md"

# Hours to reach "can use it in a small project", by category. A guess that a person should tune.
CATEGORY_HOURS = {
    "Programming languages": 25, "Web development": 14, "Software engineering": 12, "Cloud and DevOps": 8,
    "Databases": 10, "Data and analytics": 10, "Machine learning and AI": 20, "Computer science fundamentals": 15,
    "Testing and QA": 8, "Embedded and electronics": 12, "Electrical engineering": 12, "VLSI and chip design": 14,
    "Mechanical design and manufacturing": 10, "Civil and structural engineering": 10, "HR and people": 6,
    "Sales, marketing and operations": 6, "Finance and accounts": 6, "Professional skills": 4,
    "Business and analysis": 6,
}
HOURS = {
    "data-structures": 30, "algorithms": 30, "python": 25, "java": 30, "cpp": 30, "c": 25, "sql": 15, "system-design": 20,
    "deep-learning": 30, "machine-learning": 30, "git": 4, "docker": 8, "html": 8, "css": 10, "javascript": 30,
    "react": 20, "dbms": 15, "operating-systems": 20, "computer-networks": 20, "object-oriented-programming": 15,
    "statistics": 20, "kubernetes": 12, "aws": 12, "node-js": 15, "typescript": 12, "linux": 10,
}

PREREQUISITES = {
    "algorithms": ["data-structures"], "design-patterns": ["object-oriented-programming"],
    "software-architecture": ["design-patterns"], "system-design": ["dbms", "rest-api"],
    "react": ["javascript", "html", "css"], "next-js": ["react"], "redux": ["react"],
    "angular": ["typescript", "html", "css"], "vue-js": ["javascript"], "typescript": ["javascript"],
    "node-js": ["javascript"], "webpack": ["javascript"], "tailwind-css": ["css"], "bootstrap": ["html", "css"],
    "responsive-design": ["css"], "css": ["html"], "spring-boot": ["java", "rest-api"], "django": ["python"],
    "graphql": ["rest-api"], "microservices": ["rest-api", "docker"], "docker": ["linux"],
    "kubernetes": ["docker"], "helm": ["kubernetes"], "terraform": ["cloud-computing"], "ansible": ["linux"],
    "aws": ["cloud-computing"], "microsoft-azure": ["cloud-computing"], "google-cloud": ["cloud-computing"],
    "ci-cd": ["git"], "github-actions": ["git", "ci-cd"], "jenkins": ["ci-cd"], "gitlab": ["git"],
    "prometheus": ["linux"], "grafana": ["prometheus"], "postgresql": ["sql"], "mysql": ["sql"],
    "database-design": ["sql", "dbms"], "pandas": ["python"], "numpy": ["python"], "matplotlib": ["python"],
    "seaborn": ["matplotlib"], "scikit-learn": ["python", "machine-learning"],
    "machine-learning": ["python", "statistics"], "deep-learning": ["machine-learning"],
    "neural-networks": ["machine-learning"], "tensorflow": ["deep-learning"], "pytorch": ["deep-learning"],
    "keras": ["deep-learning"], "natural-language-processing": ["machine-learning"],
    "computer-vision": ["deep-learning"], "mlops": ["machine-learning", "docker"], "hugging-face": ["deep-learning"],
    "large-language-models": ["deep-learning"], "generative-ai": ["large-language-models"],
    "xgboost": ["machine-learning"], "data-visualization": ["data-analysis"], "power-bi": ["data-analysis"],
    "tableau": ["data-analysis"], "etl": ["sql"], "data-warehousing": ["sql", "database-design"],
    "hypothesis-testing": ["statistics"], "a-b-testing": ["hypothesis-testing"],
    "test-automation": ["manual-testing"], "selenium": ["test-automation"], "cypress": ["javascript", "test-automation"],
    "playwright": ["javascript", "test-automation"], "jest": ["javascript"], "junit": ["java", "unit-testing"],
    "testng": ["java"], "appium": ["test-automation"], "api-testing": ["rest-api"], "jmeter": ["performance-testing"],
    "cucumber": ["test-automation"], "regression-testing": ["test-cases"], "test-cases": ["manual-testing"],
    "embedded-systems": ["digital-electronics", "embedded-c"], "embedded-c": ["c", "microcontrollers"],
    "rtos": ["embedded-c"], "freertos": ["rtos"], "stm32": ["embedded-c", "microcontrollers"], "esp32": ["embedded-c"],
    "arduino": ["microcontrollers"], "arm-cortex": ["microcontrollers"], "firmware-development": ["embedded-c"],
    "uart": ["embedded-c"], "i2c": ["embedded-c"], "spi": ["embedded-c"], "verilog": ["digital-electronics"],
    "systemverilog": ["verilog"], "uvm": ["systemverilog"], "rtl-design": ["verilog"], "fpga": ["verilog"],
    "xilinx-vivado": ["fpga"], "static-timing-analysis": ["rtl-design"],
    "finite-element-analysis": ["strength-of-materials"], "ansys": ["finite-element-analysis"],
    "solidworks": ["engineering-drawing"], "catia": ["3d-modeling"], "structural-design": ["structural-analysis"],
    "rcc-design": ["structural-analysis", "concrete-technology"], "staad-pro": ["structural-analysis"],
    "etabs": ["structural-analysis"], "primavera-p6": ["project-scheduling"], "payroll": ["hr-policies"],
    "hris": ["hr-policies"], "workday": ["hris"], "bamboohr": ["hris"], "zoho-people": ["hris"],
    "hr-analytics": ["hris", "microsoft-excel"], "talent-acquisition": ["recruitment"],
    "candidate-sourcing": ["recruitment"], "performance-management": ["hr-policies"],
    "compensation-and-benefits": ["payroll"], "gst": ["accounting"], "reconciliation": ["accounting"],
    "accounts-payable": ["accounting"], "accounts-receivable": ["accounting"], "financial-reporting": ["accounting"],
    "financial-analysis": ["accounting", "microsoft-excel"], "lead-generation": ["sales"],
    "account-management": ["sales"], "business-development": ["sales"], "email-marketing": ["digital-marketing"],
    "google-ads": ["digital-marketing"],
}

R = "Official docs"
RESOURCES = {
    "python": [("Python tutorial", "https://docs.python.org/3/tutorial/", R)],
    "java": [("Learn Java (dev.java)", "https://dev.java/learn/", R)],
    "javascript": [("JavaScript on MDN", "https://developer.mozilla.org/en-US/docs/Web/JavaScript", "MDN")],
    "typescript": [("TypeScript documentation", "https://www.typescriptlang.org/docs/", R)],
    "html": [("HTML on MDN", "https://developer.mozilla.org/en-US/docs/Web/HTML", "MDN")],
    "css": [("CSS on MDN", "https://developer.mozilla.org/en-US/docs/Web/CSS", "MDN")],
    "react": [("Learn React", "https://react.dev/learn", R)],
    "angular": [("Angular overview", "https://angular.dev/overview", R)],
    "vue-js": [("Vue guide", "https://vuejs.org/guide/introduction.html", R)],
    "next-js": [("Next.js documentation", "https://nextjs.org/docs", R)],
    "node-js": [("Learn Node.js", "https://nodejs.org/en/learn", R)],
    "tailwind-css": [("Tailwind CSS documentation", "https://tailwindcss.com/docs", R)],
    "bootstrap": [("Bootstrap documentation", "https://getbootstrap.com/docs/", R)],
    "webpack": [("Webpack concepts", "https://webpack.js.org/concepts/", R)],
    "redux": [("Redux essentials", "https://redux.js.org/tutorials/essentials/part-1-overview-concepts", R)],
    "graphql": [("Learn GraphQL", "https://graphql.org/learn/", R)],
    "spring-boot": [("Spring guides", "https://spring.io/guides", R)],
    "django": [("Django tutorial", "https://docs.djangoproject.com/en/stable/intro/tutorial01/", R)],
    "rest-api": [("RESTful API tutorial", "https://restfulapi.net/", "Public site")],
    "microservices": [("Microservices patterns", "https://microservices.io/", "Public site")],
    "git": [("Git documentation", "https://git-scm.com/doc", R)],
    "docker": [("Docker get started", "https://docs.docker.com/get-started/", R)],
    "kubernetes": [("Kubernetes tutorials", "https://kubernetes.io/docs/tutorials/", R)],
    "terraform": [("Terraform tutorials", "https://developer.hashicorp.com/terraform/tutorials", R)],
    "ansible": [("Ansible getting started", "https://docs.ansible.com/ansible/latest/getting_started/index.html", R)],
    "jenkins": [("Jenkins tutorials", "https://www.jenkins.io/doc/tutorials/", R)],
    "github-actions": [("Learn GitHub Actions", "https://docs.github.com/en/actions/learn-github-actions", R)],
    "linux": [("Linux Journey", "https://linuxjourney.com/", "Public site")],
    "nginx": [("Nginx beginner's guide", "https://nginx.org/en/docs/beginners_guide.html", R)],
    "prometheus": [("Prometheus overview", "https://prometheus.io/docs/introduction/overview/", R)],
    "grafana": [("Grafana getting started", "https://grafana.com/docs/grafana/latest/getting-started/", R)],
    "aws": [("AWS getting started", "https://aws.amazon.com/getting-started/", R)],
    "microsoft-azure": [("Azure training", "https://learn.microsoft.com/en-us/training/azure/", R)],
    "google-cloud": [("Google Cloud get started", "https://cloud.google.com/docs/get-started", R)],
    "helm": [("Helm quickstart", "https://helm.sh/docs/intro/quickstart/", R)],
    "maven": [("Maven getting started", "https://maven.apache.org/guides/getting-started/", R)],
    "gradle": [("Gradle user guide", "https://docs.gradle.org/current/userguide/userguide.html", R)],
    "gitlab": [("GitLab tutorials", "https://docs.gitlab.com/ee/tutorials/", R)],
    "sql": [("PostgreSQL SQL tutorial", "https://www.postgresql.org/docs/current/tutorial-sql.html", R)],
    "postgresql": [("PostgreSQL tutorial", "https://www.postgresql.org/docs/current/tutorial.html", R)],
    "mysql": [("MySQL tutorial", "https://dev.mysql.com/doc/refman/8.0/en/tutorial.html", R)],
    "mongodb": [("MongoDB University", "https://learn.mongodb.com/", R)],
    "redis": [("Redis get started", "https://redis.io/docs/latest/get-started/", R)],
    "data-structures": [("Data structures (GeeksforGeeks)", "https://www.geeksforgeeks.org/data-structures/", "Public site"),
                        ("NPTEL courses", "https://nptel.ac.in/courses", "NPTEL")],
    "algorithms": [("Algorithms (GeeksforGeeks)", "https://www.geeksforgeeks.org/fundamentals-of-algorithms/", "Public site"),
                   ("NPTEL courses", "https://nptel.ac.in/courses", "NPTEL")],
    "dbms": [("NPTEL courses", "https://nptel.ac.in/courses", "NPTEL")],
    "operating-systems": [("Operating Systems: Three Easy Pieces", "https://pages.cs.wisc.edu/~remzi/OSTEP/", "Free book"),
                          ("NPTEL courses", "https://nptel.ac.in/courses", "NPTEL")],
    "computer-networks": [("Computer networking lectures", "https://gaia.cs.umass.edu/kurose_ross/online_lectures.htm", "Free lectures"),
                          ("NPTEL courses", "https://nptel.ac.in/courses", "NPTEL")],
    "system-design": [("System design primer", "https://github.com/donnemartin/system-design-primer", "Public repository")],
    "design-patterns": [("Design patterns", "https://refactoring.guru/design-patterns", "Public site")],
    "object-oriented-programming": [("Learn Java: classes and objects", "https://dev.java/learn/", R)],
    "agile": [("Agile manifesto", "https://agilemanifesto.org/", "Public site")],
    "machine-learning": [("scikit-learn user guide", "https://scikit-learn.org/stable/user_guide.html", R)],
    "scikit-learn": [("scikit-learn user guide", "https://scikit-learn.org/stable/user_guide.html", R)],
    "pytorch": [("PyTorch tutorials", "https://pytorch.org/tutorials/", R)],
    "tensorflow": [("TensorFlow tutorials", "https://www.tensorflow.org/tutorials", R)],
    "keras": [("Keras getting started", "https://keras.io/getting_started/", R)],
    "pandas": [("pandas getting started", "https://pandas.pydata.org/docs/getting_started/index.html", R)],
    "numpy": [("NumPy absolute beginners", "https://numpy.org/doc/stable/user/absolute_beginners.html", R)],
    "matplotlib": [("Matplotlib quick start", "https://matplotlib.org/stable/users/explain/quick_start.html", R)],
    "seaborn": [("Seaborn tutorial", "https://seaborn.pydata.org/tutorial.html", R)],
    "hugging-face": [("Hugging Face learn", "https://huggingface.co/learn", R)],
    "apache-spark": [("Spark quick start", "https://spark.apache.org/docs/latest/quick-start.html", R)],
    "apache-kafka": [("Kafka quickstart", "https://kafka.apache.org/quickstart", R)],
    "tableau": [("Tableau training", "https://www.tableau.com/learn/training", R)],
    "power-bi": [("Power BI fundamentals", "https://learn.microsoft.com/en-us/power-bi/fundamentals/", R)],
    "statistics": [("Statistics and probability (Khan Academy)", "https://www.khanacademy.org/math/statistics-probability", "Khan Academy")],
    "xgboost": [("XGBoost tutorials", "https://xgboost.readthedocs.io/en/stable/tutorials/index.html", R)],
    "junit": [("JUnit 5 user guide", "https://junit.org/junit5/docs/current/user-guide/", R)],
    "selenium": [("Selenium documentation", "https://www.selenium.dev/documentation/", R)],
    "cypress": [("Cypress documentation", "https://docs.cypress.io/", R)],
    "playwright": [("Playwright introduction", "https://playwright.dev/docs/intro", R)],
    "jest": [("Jest getting started", "https://jestjs.io/docs/getting-started", R)],
    "postman": [("Postman learning centre", "https://learning.postman.com/docs/getting-started/overview/", R)],
    "jmeter": [("JMeter getting started", "https://jmeter.apache.org/usermanual/get-started.html", R)],
    "appium": [("Appium introduction", "https://appium.io/docs/en/latest/intro/", R)],
    "cucumber": [("Cucumber 10-minute tutorial", "https://cucumber.io/docs/guides/10-minute-tutorial/", R)],
    "jira": [("Jira guides", "https://www.atlassian.com/software/jira/guides", R)],
    "figma": [("Figma help centre", "https://help.figma.com/", R)],
    "canva": [("Canva design school", "https://www.canva.com/designschool/", R)],
    "microsoft-excel": [("Excel help", "https://support.microsoft.com/en-us/excel", R)],
    "google-sheets": [("Google Docs editors help", "https://support.google.com/docs", R)],
    "google-analytics": [("Google Skillshop", "https://skillshop.withgoogle.com/", R)],
    "google-ads": [("Google Skillshop", "https://skillshop.withgoogle.com/", R)],
    "digital-marketing": [("Google Digital Garage", "https://learndigital.withgoogle.com/digitalgarage", R)],
    "salesforce": [("Trailhead", "https://trailhead.salesforce.com/", R)],
    "arduino": [("Arduino learn", "https://docs.arduino.cc/learn/", R)],
    "raspberry-pi": [("Raspberry Pi documentation", "https://www.raspberrypi.com/documentation/", R)],
    "esp32": [("ESP-IDF get started", "https://docs.espressif.com/projects/esp-idf/en/latest/esp32/get-started/", R)],
    "freertos": [("FreeRTOS documentation", "https://www.freertos.org/Documentation/00-Overview", R)],
    "mqtt": [("MQTT getting started", "https://mqtt.org/getting-started/", R)],
    "matlab": [("MATLAB Onramp", "https://www.mathworks.com/learn/tutorials/matlab-onramp.html", R)],
    "verilog": [("Verilog tutorial (ChipVerify)", "https://www.chipverify.com/verilog/verilog-tutorial", "Public site")],
    "autocad": [("AutoCAD learning", "https://www.autodesk.com/learn/ondemand/curated/autocad", R)],
    "fusion-360": [("Fusion learning", "https://www.autodesk.com/learn/ondemand/curated/fusion", R)],
    "revit": [("Revit learning", "https://www.autodesk.com/learn/ondemand/curated/revit", R)],
    "ansys": [("Ansys learning resources", "https://www.ansys.com/academic/learning-resources", R)],
    "gis": [("QGIS training manual", "https://docs.qgis.org/latest/en/docs/training_manual/", R)],
}

# Where the question bank's topics and the coding problems' topics point in the skill catalogue.
TOPIC_SKILLS = {
    "Data structures and algorithms": ["data-structures", "algorithms", "problem-solving"],
    "Object-oriented programming": ["object-oriented-programming", "design-patterns"],
    "Database management": ["dbms", "sql", "database-design"],
    "Operating systems": ["operating-systems", "linux"],
    "Computer networks": ["computer-networks", "network-security"],
    "Digital electronics": ["digital-electronics"], "Analog electronics": ["analog-electronics"],
    "Electrical machines": ["electrical-machines"], "Power systems": ["power-systems"],
    "Thermodynamics": ["thermodynamics"], "Fluid mechanics": ["fluid-mechanics"],
    "Strength of materials": ["strength-of-materials"], "Structural analysis": ["structural-analysis"],
    "Concrete technology": ["concrete-technology"], "Machine design": ["machine-design"],
    "Manufacturing": ["manufacturing-processes"], "Surveying": ["surveying"],
    "Geotechnical engineering": ["soil-mechanics", "foundation-engineering"],
    "Workplace communication": ["communication-skills"],
    "Quantitative aptitude": ["aptitude"], "Logical reasoning": ["aptitude", "critical-thinking"],
    "Verbal ability": ["aptitude", "communication-skills"],
}
CODING_TOPIC_SKILLS = {
    "arrays": ["data-structures", "algorithms"], "strings": ["data-structures", "algorithms"],
    "hashing": ["data-structures"], "two-pointers": ["algorithms"], "stack": ["data-structures"],
    "binary-search": ["algorithms"], "trees": ["data-structures"], "graphs": ["data-structures", "algorithms"],
    "dp": ["algorithms"], "greedy": ["algorithms"],
}
# Category-level fallbacks for skills with no link of their own. General sources only.
FALLBACK = [("freeCodeCamp", "https://www.freecodecamp.org/learn", "freeCodeCamp"),
            ("NPTEL courses", "https://nptel.ac.in/courses", "NPTEL")]


def main() -> None:
    taxonomy = {s["id"]: s for s in json.loads(TAXONOMY.read_text(encoding="utf-8"))["skills"]}
    problems = []
    for where, ids in [("HOURS", HOURS), ("RESOURCES", RESOURCES), ("PREREQUISITES", PREREQUISITES)]:
        problems += [f"{where}: unknown skill {i}" for i in ids if i not in taxonomy]
    problems += [f"PREREQUISITES: unknown prerequisite {p} of {k}" for k, v in PREREQUISITES.items() for p in v if p not in taxonomy]
    for mapping in (TOPIC_SKILLS, CODING_TOPIC_SKILLS):
        problems += [f"topic map: unknown skill {i}" for v in mapping.values() for i in v if i not in taxonomy]
    if problems:
        raise SystemExit("\n".join(problems))

    skills = {}
    for sid, s in sorted(taxonomy.items()):
        entry = {"hours": HOURS.get(sid, CATEGORY_HOURS.get(s["category"], 8))}
        if sid in PREREQUISITES:
            entry["prerequisites"] = PREREQUISITES[sid]
        if sid in RESOURCES:
            entry["resources"] = [{"title": t, "url": u, "provider": p} for t, u, p in RESOURCES[sid]]
        skills[sid] = entry
    guide = {
        "version": 1,
        "note": "Hours are estimates for using a skill in a small project. Links are free public material, written from memory and listed in docs/roadmap-resources.md for checking by hand.",
        "fallbackResources": [{"title": t, "url": u, "provider": p} for t, u, p in FALLBACK],
        "topicSkills": TOPIC_SKILLS,
        "codingTopicSkills": CODING_TOPIC_SKILLS,
        "skills": skills,
    }
    OUT.write_text(json.dumps(guide, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")

    lines = ["# Roadmap resources", "",
             "Every link the roadmap can show, so a person can open them and check each one. They are plain links to",
             "free, public material: nothing is copied or fetched, and none was opened when it was written. Generated",
             "by `tools/roadmap/build_guide.py`; edit the script, not this file.", "",
             f"{len(RESOURCES)} skills have their own links. Any other skill shows the two general sources at the end.", "",
             "| Skill | Hours | Link | Provider |", "| --- | --- | --- | --- |"]
    for sid in sorted(RESOURCES):
        for title, url, provider in RESOURCES[sid]:
            lines.append(f"| {taxonomy[sid]['name']} (`{sid}`) | {skills[sid]['hours']} | [{title}]({url}) | {provider} |")
    lines += ["", "## General sources (skills with no link of their own)", ""]
    lines += [f"- [{t}]({u}) ({p})" for t, u, p in FALLBACK]
    DOC.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(skills)} skills, {len(RESOURCES)} with links, {len(PREREQUISITES)} with prerequisites")


if __name__ == "__main__":
    main()
