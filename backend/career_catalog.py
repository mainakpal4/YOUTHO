"""Curated career taxonomy, skill synonym normalizer, and verified free courses."""

from typing import TypedDict


class CourseEntry(TypedDict):
    title: str
    platform: str
    url: str
    duration: str


class RoadmapEntry(TypedDict):
    title: str
    category: str
    timeframe: str


class CareerProfile(TypedDict):
    title: str
    description: str
    summary: str
    core_skills: set[str]
    bonus_skills: set[str]
    interests: set[str]
    degree_priors: set[str]
    skill_gaps: list[str]
    roadmap: list[RoadmapEntry]
    courses: list[CourseEntry]


# Maps common abbreviations, variants, and layman terms to canonical skill/interest tokens
SYNONYMS: dict[str, str] = {
    "js": "javascript",
    "ts": "typescript",
    "reactjs": "react",
    "react.js": "react",
    "nextjs": "next.js",
    "nodejs": "node.js",
    "ml": "machine learning",
    "ai": "artificial intelligence",
    "dl": "deep learning",
    "genai": "generative ai",
    "llm": "generative ai",
    "llms": "generative ai",
    "power bi": "powerbi",
    "ms excel": "excel",
    "spreadsheets": "excel",
    "sheets": "excel",
    "excel / sheets": "excel",
    "ui": "ui/ux",
    "ux": "ui/ux",
    "figma / design": "figma",
    "ui/ux design": "ui/ux",
    "drawing": "ui/ux",
    "sketching": "ui/ux",
    "layouts": "ui/ux",
    "wireframes": "wireframing",
    "cyber security": "cybersecurity",
    "infosec": "cybersecurity",
    "ethical hacking": "cybersecurity",
    "scams": "cybersecurity",
    "passwords": "cybersecurity",
    "attacks": "cybersecurity",
    "leaks": "cybersecurity",
    "cyber": "cybersecurity",
    "aws": "cloud",
    "azure": "cloud",
    "gcp": "cloud",
    "docker": "devops",
    "kubernetes": "devops",
    "seo": "digital marketing",
    "social media": "digital marketing",
    "instagram": "digital marketing",
    "reels": "digital marketing",
    "followers": "digital marketing",
    "content creation": "content writing",
    "copywriting": "content writing",
    "c++": "cpp",
    "arduino": "embedded",
    "iot": "embedded",
    "soldering": "embedded",
    "circuit": "embedded",
    "sensors": "embedded",
    "drones": "embedded",
    "gadgets": "embedded",
    "chips": "embedded",
    "accounting": "finance",
    "tally": "finance",
    "budgets": "finance",
    "profits": "finance",
    "investments": "finance",
    "commerce": "finance",
    "b.com": "commerce",
    "bcom": "commerce",
    "bba": "business",
    "mba": "business",
    "cse": "computer science",
    "cs": "computer science",
    "ece": "electronics",
    "eee": "electronics",
    "mech": "mechanical",
    "b.des": "design",
    "bdes": "design",
    "public speaking": "communication",
    "teaching": "education",
    "mentoring": "education",
}


def normalize_text_tokens(items: list[str] | str) -> set[str]:
    """Normalize raw phrases and abbreviations into canonical skill/interest tokens."""
    if isinstance(items, str):
        items = [items]

    tokens: set[str] = set()
    for raw in items:
        lowered = raw.lower().strip()
        if not lowered:
            continue
        if lowered in SYNONYMS:
            tokens.add(SYNONYMS[lowered])
        # Check multi-word synonym substrings
        for phrase, canonical in SYNONYMS.items():
            if " " in phrase and phrase in lowered:
                tokens.add(canonical)
        # Split into individual cleaned tokens
        for part in lowered.replace("/", " ").replace(",", " ").replace("&", " ").split():
            cleaned = part.strip(".-_()[]")
            if len(cleaned) <= 1 and cleaned not in {"c", "r"}:
                continue
            tokens.add(SYNONYMS.get(cleaned, cleaned))
    return tokens


CAREER_CATALOG: list[CareerProfile] = [
    {
        "title": "AI / Machine Learning Engineer",
        "description": "Builds intelligent applications, generative AI assistants, NLP pipelines, and predictive machine learning models in Python.",
        "summary": "Build smart apps, AI assistants, and prediction tools used in modern tech companies.",
        "core_skills": {"python", "machine learning", "artificial intelligence", "deep learning", "generative ai", "pytorch", "tensorflow", "nlp"},
        "bonus_skills": {"sql", "fastapi", "math", "statistics", "pandas", "git"},
        "interests": {"artificial intelligence", "smart", "automation", "research", "agents", "ml"},
        "degree_priors": {"computer", "cse", "it", "data", "mathematics", "engineering"},
        "skill_gaps": ["Prompt & AI App Building", "Python APIs (FastAPI)", "Model Evaluation & RAG"],
        "roadmap": [
            {"title": "Learn Python data structures & build a small AI helper script", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Build a real student-facing AI project and host it online", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Message 3 ML engineers for feedback on your GitHub project", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Intro to Machine Learning (Free)", "platform": "Kaggle Learn", "url": "https://www.kaggle.com/learn/intro-to-machine-learning", "duration": "4 hrs • Bite-sized"},
            {"title": "CS50 AI with Python (Free Audit)", "platform": "Harvard / edX", "url": "https://cs50.harvard.edu/ai/", "duration": "Self-paced"},
        ],
    },
    {
        "title": "Full-Stack Software Engineer",
        "description": "Designs and builds complete websites and web applications covering frontend UI, backend APIs, and databases.",
        "summary": "Create complete websites and web apps from what users see on screen to the database behind it.",
        "core_skills": {"javascript", "typescript", "react", "next.js", "html", "css", "node.js", "java", "cpp"},
        "bonus_skills": {"sql", "python", "api", "git", "postgresql", "mongodb", "coding"},
        "interests": {"websites", "apps", "web", "software", "building", "coding", "products"},
        "degree_priors": {"computer", "cse", "it", "bca", "mca", "software"},
        "skill_gaps": ["React & Next.js Basics", "Databases & User Login", "Deploying Live Apps"],
        "roadmap": [
            {"title": "Practice HTML, CSS, JavaScript, and React fundamentals", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Build & deploy a full-stack app with login and database", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Join a weekend hackathon or pair up with a YOUTHO peer", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Responsive Web & JavaScript (Free)", "platform": "freeCodeCamp", "url": "https://www.freecodecamp.org/learn/", "duration": "Bite-sized modules"},
            {"title": "Full Stack Open (Free)", "platform": "Univ. of Helsinki", "url": "https://fullstackopen.com/en/", "duration": "Self-paced"},
        ],
    },
    {
        "title": "Data & Product Analytics",
        "description": "Analyzes business and user datasets with SQL, Excel, Python/Pandas, and BI dashboards to guide decisions.",
        "summary": "Turn numbers and user behavior into clear charts and smart business decisions.",
        "core_skills": {"sql", "excel", "tableau", "powerbi", "pandas", "statistics", "analytics"},
        "bonus_skills": {"python", "r", "communication", "finance", "business"},
        "interests": {"data", "numbers", "analytics", "charts", "business", "insights"},
        "degree_priors": {"commerce", "economics", "statistics", "mathematics", "business", "data", "bba"},
        "skill_gaps": ["SQL Queries", "Excel / BI Dashboards", "Explaining Insights Simply"],
        "roadmap": [
            {"title": "Practice SQL queries and spreadsheet charts for 30 mins/day", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Analyze a public dataset and publish a visual case study", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Ask a working Data Analyst to review your dashboard", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "SQLBolt Interactive Lessons (Free)", "platform": "SQLBolt", "url": "https://sqlbolt.com/", "duration": "2 hrs • Interactive"},
            {"title": "Pandas & Data Visualization (Free)", "platform": "Kaggle Learn", "url": "https://www.kaggle.com/learn/pandas", "duration": "4 hrs • Bite-sized"},
        ],
    },
    {
        "title": "UI/UX & Product Design",
        "description": "Researches user needs, designs intuitive wireframes, visual interfaces, colors, layouts, and prototypes in Figma.",
        "summary": "Design friendly, easy-to-use mobile apps and websites that anyone can understand at a glance.",
        "core_skills": {"figma", "ui/ux", "design", "wireframing", "prototyping", "illustrator", "photoshop", "canva"},
        "bonus_skills": {"html", "css", "communication", "research", "creative"},
        "interests": {"design", "art", "creative", "visual", "screens", "apps", "user", "colors", "buttons"},
        "degree_priors": {"design", "fine", "arts", "media", "computer", "architecture"},
        "skill_gaps": ["Figma Component Systems", "User Interviews", "Portfolio Case Studies"],
        "roadmap": [
            {"title": "Learn Figma auto-layout by recreating 3 everyday app screens", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Redesign a confusing student website and document your process", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Book a free 15-min portfolio review on ADPList", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Figma for Beginners (Free)", "platform": "Figma Learn", "url": "https://help.figma.com/hc/en-us/sections/4405269443991", "duration": "Bite-sized"},
            {"title": "Foundations of UX Design (Free Audit)", "platform": "Google / Coursera", "url": "https://www.coursera.org/learn/foundations-user-experience-design", "duration": "Self-paced"},
        ],
    },
    {
        "title": "Product Management",
        "description": "Leads cross-functional engineering and design teams to define product strategy, user problems, and roadmaps.",
        "summary": "Guide tech and design teams by understanding user problems and deciding what to build next.",
        "core_skills": {"product", "strategy", "leadership", "communication", "management", "roadmapping"},
        "bonus_skills": {"sql", "figma", "excel", "analytics", "marketing", "business"},
        "interests": {"startups", "business", "strategy", "products", "leadership", "management"},
        "degree_priors": {"business", "bba", "mba", "commerce", "engineering", "economics"},
        "skill_gaps": ["Writing Simple Feature Plans (PRDs)", "Funnel Metrics", "User Research"],
        "roadmap": [
            {"title": "Write 3 short breakdowns of apps you use and how to improve them", "category": "project", "timeframe": "Weeks 1-3"},
            {"title": "Learn basic SQL and product funnel metrics", "category": "skill", "timeframe": "Weeks 4-5"},
            {"title": "Team up with student developers to launch a small idea", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Digital Product Management (Free Audit)", "platform": "Coursera", "url": "https://www.coursera.org/learn/uva-darden-digital-product-management", "duration": "Self-paced"},
            {"title": "SWAYAM / NPTEL Entrepreneurship (Free)", "platform": "SWAYAM India", "url": "https://swayam.gov.in/", "duration": "Free option"},
        ],
    },
    {
        "title": "Cloud & DevOps Engineer",
        "description": "Automates software deployments, manages Linux servers, containers, CI/CD pipelines, and cloud infrastructure.",
        "summary": "Keep websites and apps fast, reliable, and online 24/7 using cloud servers and automation.",
        "core_skills": {"cloud", "devops", "linux", "bash", "networking", "terraform", "ci/cd"},
        "bonus_skills": {"python", "git", "security", "api", "scripting"},
        "interests": {"servers", "cloud", "infrastructure", "automation", "systems"},
        "degree_priors": {"computer", "cse", "it", "electronics", "engineering"},
        "skill_gaps": ["Linux & Shell Scripting", "Docker Containers", "AWS / Cloud Core Services"],
        "roadmap": [
            {"title": "Learn Linux command line basics and Git workflows", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Containerize a small web app with Docker and deploy it free", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Prepare for AWS Cloud Practitioner or Azure Fundamentals", "category": "certification", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "AWS Cloud Practitioner Essentials (Free)", "platform": "AWS Skill Builder", "url": "https://explore.skillbuilder.aws/learn", "duration": "6 hrs • Free"},
            {"title": "Linux & DevOps Basics (Free)", "platform": "freeCodeCamp", "url": "https://www.freecodecamp.org/news/tag/devops/", "duration": "Self-paced"},
        ],
    },
    {
        "title": "Cybersecurity Analyst",
        "description": "Protects applications, networks, and organizations from vulnerabilities, phishing, and security breaches.",
        "summary": "Find security weaknesses and protect people, websites, and company data from hackers.",
        "core_skills": {"cybersecurity", "networking", "linux", "security", "wireshark", "kali", "penetration"},
        "bonus_skills": {"python", "bash", "cloud", "problem", "solving"},
        "interests": {"security", "hacking", "privacy", "networks", "defense"},
        "degree_priors": {"computer", "cse", "it", "cyber", "electronics"},
        "skill_gaps": ["TCP/IP & Network Security", "Web Vulnerability Testing (OWASP)", "SIEM & Log Analysis"],
        "roadmap": [
            {"title": "Complete beginner networking & Linux security rooms", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Practice safe web security labs (OWASP Top 10) and write short notes", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Connect with SOC analysts on LinkedIn for entry-level prep", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Pre-Security Learning Path (Free Tier)", "platform": "TryHackMe", "url": "https://tryhackme.com/path/outline/presecurity", "duration": "Hands-on labs"},
            {"title": "Cybersecurity Fundamentals (Free)", "platform": "IBM SkillsBuild", "url": "https://skillsbuild.org/", "duration": "Self-paced"},
        ],
    },
    {
        "title": "Digital Marketing & Growth Specialist",
        "description": "Grows brands and products through SEO, social media campaigns, content funnels, and ad analytics.",
        "summary": "Help companies reach the right audience online using social media, SEO, and storytelling.",
        "core_skills": {"digital marketing", "marketing", "social", "content", "canva", "copywriting"},
        "bonus_skills": {"excel", "analytics", "communication", "video", "editing", "writing"},
        "interests": {"marketing", "brands", "social", "content", "growth", "advertising"},
        "degree_priors": {"business", "bba", "commerce", "arts", "media", "mass", "management"},
        "skill_gaps": ["SEO & Keyword Research", "Google Analytics Basics", "Campaign Case Studies"],
        "roadmap": [
            {"title": "Learn SEO fundamentals and Google Analytics 4 basics", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Run a mock or local small-business growth campaign & track clicks", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Earn the free Google Digital Garage certification", "category": "certification", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Fundamentals of Digital Marketing (Free)", "platform": "Google Skillshop", "url": "https://skillshop.exceedlms.com/student/catalog", "duration": "Free certificate"},
            {"title": "Inbound Marketing Course (Free)", "platform": "HubSpot Academy", "url": "https://academy.hubspot.com/courses/inbound-marketing", "duration": "4 hrs • Free"},
        ],
    },
    {
        "title": "Financial & Business Analyst",
        "description": "Evaluates financial statements, budgets, valuation models, and business performance for growth.",
        "summary": "Help organizations manage money, forecasts, and investments with clear financial analysis.",
        "core_skills": {"finance", "excel", "accounting", "valuation", "financial", "economics"},
        "bonus_skills": {"sql", "powerbi", "tableau", "communication", "statistics"},
        "interests": {"finance", "investing", "markets", "banking", "numbers", "business"},
        "degree_priors": {"commerce", "finance", "economics", "bba", "mba", "accounting"},
        "skill_gaps": ["Financial Modeling in Excel", "Ratio & Statement Analysis", "BI Reporting"],
        "roadmap": [
            {"title": "Master Excel formulas, PivotTables, and financial statements", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Build a 3-statement model for a public Indian or global company", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Connect with junior financial analysts on LinkedIn", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Financial Markets (Free Audit)", "platform": "Yale / Coursera", "url": "https://www.coursera.org/learn/financial-markets-global", "duration": "Self-paced"},
            {"title": "Corporate Finance Basics (Free)", "platform": "CFI Free Courses", "url": "https://corporatefinanceinstitute.com/resources/", "duration": "Bite-sized"},
        ],
    },
    {
        "title": "Embedded Systems & IoT Engineer",
        "description": "Programs microcontrollers, sensors, robotics, and smart hardware devices using C, C++, and electronics.",
        "summary": "Build smart physical devices, sensors, and robotics where software meets hardware.",
        "core_skills": {"embedded", "c", "cpp", "electronics", "microcontroller", "robotics", "verilog", "pcb"},
        "bonus_skills": {"python", "linux", "networking", "hardware"},
        "interests": {"hardware", "robotics", "electronics", "iot", "machines", "devices"},
        "degree_priors": {"electronics", "ece", "eee", "mechanical", "instrumentation", "robotics"},
        "skill_gaps": ["Embedded C / RTOS Basics", "Sensor Protocols (I2C, SPI, UART)", "IoT Cloud Dashboards"],
        "roadmap": [
            {"title": "Practice Embedded C and simulate circuits on Wokwi/Tinkercad", "category": "skill", "timeframe": "Weeks 1-2"},
            {"title": "Build a sensor-to-web dashboard prototype (ESP32/Arduino)", "category": "project", "timeframe": "Weeks 3-5"},
            {"title": "Share hardware demo videos on LinkedIn & connect with IoT engineers", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "NPTEL Embedded Systems Design (Free)", "platform": "NPTEL / SWAYAM", "url": "https://nptel.ac.in/", "duration": "Self-paced"},
            {"title": "Free Online Circuit Simulator", "platform": "Wokwi", "url": "https://wokwi.com/", "duration": "Hands-on"},
        ],
    },
    {
        "title": "Content & Technical Writer",
        "description": "Writes clear articles, product documentation, guides, and educational content that simplify complex ideas.",
        "summary": "Turn complicated ideas into clear articles, user guides, and digital content people love to read.",
        "core_skills": {"writing", "content writing", "communication", "documentation", "blogging", "editing"},
        "bonus_skills": {"digital marketing", "research", "html", "markdown", "figma"},
        "interests": {"writing", "storytelling", "content", "books", "media", "explaining"},
        "degree_priors": {"arts", "english", "journalism", "media", "humanities", "ba"},
        "skill_gaps": ["Structured Technical Docs", "SEO Writing", "Public Writing Portfolio"],
        "roadmap": [
            {"title": "Write 3 beginner-friendly guides explaining tools you use daily", "category": "project", "timeframe": "Weeks 1-3"},
            {"title": "Learn Markdown, Docs-as-Code, and content editing checklists", "category": "skill", "timeframe": "Weeks 4-5"},
            {"title": "Publish on Medium/Hashnode and ask editors for feedback", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Technical Writing Courses (Free)", "platform": "Google Developers", "url": "https://developers.google.com/tech-writing", "duration": "4 hrs • Free"},
            {"title": "Content Marketing Certification (Free)", "platform": "HubSpot Academy", "url": "https://academy.hubspot.com/courses/content-marketing", "duration": "Free"},
        ],
    },
    {
        "title": "EdTech & Career Educator",
        "description": "Teaches concepts clearly, creates courses or workshops, and mentors learners in schools or online platforms.",
        "summary": "Teach, mentor, and build engaging courses or workshops that help others learn faster.",
        "core_skills": {"education", "communication", "presentation", "mentoring", "curriculum"},
        "bonus_skills": {"video", "writing", "canva", "python", "excel"},
        "interests": {"teaching", "mentoring", "education", "helping", "students", "training"},
        "degree_priors": {"education", "arts", "science", "b.ed", "humanities"},
        "skill_gaps": ["Lesson & Slide Design", "Interactive Quiz Design", "Online Teaching Tools"],
        "roadmap": [
            {"title": "Record 2 short 5-minute explainer lessons on a topic you love", "category": "project", "timeframe": "Weeks 1-3"},
            {"title": "Design a beginner worksheet and mini-quiz", "category": "skill", "timeframe": "Weeks 4-5"},
            {"title": "Connect with EdTech curriculum leads and instructors", "category": "networking", "timeframe": "Weeks 6-8"},
        ],
        "courses": [
            {"title": "Learning to Teach Online (Free Audit)", "platform": "Coursera", "url": "https://www.coursera.org/learn/teach-online", "duration": "Self-paced"},
            {"title": "SWAYAM Teaching & Pedagogy Courses (Free)", "platform": "SWAYAM India", "url": "https://swayam.gov.in/", "duration": "Free"},
        ],
    },
]
