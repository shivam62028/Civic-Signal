"""Build the recruiter-facing Civic Signal project guide.

Requires reportlab. Run: python scripts/generate-project-guide.py
"""

from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    HRFlowable, Image, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate,
    Spacer, Table, TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs" / "Civic-Signal-Project-Guide.pdf"
FONT_PAIRS = [
    (Path("C:/Windows/Fonts/arial.ttf"), Path("C:/Windows/Fonts/arialbd.ttf")),
    (Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")),
    (Path("/System/Library/Fonts/Supplemental/Arial.ttf"), Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf")),
]
font_pair = next(((regular, bold) for regular, bold in FONT_PAIRS if regular.exists() and bold.exists()), None)
if font_pair:
    pdfmetrics.registerFont(TTFont("Guide", str(font_pair[0])))
    pdfmetrics.registerFont(TTFont("Guide-Bold", str(font_pair[1])))
    pdfmetrics.registerFontFamily("Guide", normal="Guide", bold="Guide-Bold")
    NORMAL, BOLD = "Guide", "Guide-Bold"
else:
    NORMAL, BOLD = "Helvetica", "Helvetica-Bold"

NAVY = colors.HexColor("#1D203B")
PURPLE = colors.HexColor("#5945BF")
PURPLE_LIGHT = colors.HexColor("#F1EEFC")
TEAL = colors.HexColor("#29A78C")
GREY = colors.HexColor("#555D73")
LINE = colors.HexColor("#E1E3EE")
PALE = colors.HexColor("#F7F8FC")
WHITE = colors.white

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="CoverKicker", fontName=BOLD, fontSize=10, leading=14, textColor=TEAL, spaceAfter=9))
styles.add(ParagraphStyle(name="CoverTitle", fontName=BOLD, fontSize=32, leading=37, textColor=NAVY, spaceAfter=11))
styles.add(ParagraphStyle(name="CoverDeck", fontName=NORMAL, fontSize=14, leading=20, textColor=GREY, spaceAfter=19))
styles.add(ParagraphStyle(name="SectionTitle", fontName=BOLD, fontSize=19, leading=23, textColor=NAVY, spaceAfter=8))
styles.add(ParagraphStyle(name="SubTitle", fontName=BOLD, fontSize=11.2, leading=15, textColor=NAVY, spaceBefore=10, spaceAfter=4))
styles.add(ParagraphStyle(name="BodyGuide", fontName=NORMAL, fontSize=9.4, leading=14.1, textColor=NAVY, spaceAfter=7))
styles.add(ParagraphStyle(name="SmallGuide", fontName=NORMAL, fontSize=8.5, leading=12.2, textColor=GREY, spaceAfter=5))
styles.add(ParagraphStyle(name="TableHeadGuide", fontName=BOLD, fontSize=8.5, leading=11, textColor=WHITE))
styles.add(ParagraphStyle(name="TableGuide", fontName=NORMAL, fontSize=8.25, leading=11.5, textColor=NAVY))
styles.add(ParagraphStyle(name="TableBoldGuide", fontName=BOLD, fontSize=8.25, leading=11.5, textColor=NAVY))
styles.add(ParagraphStyle(name="CalloutGuide", fontName=NORMAL, fontSize=9.5, leading=14, textColor=NAVY))
styles.add(ParagraphStyle(name="CenterGuide", fontName=BOLD, fontSize=9, leading=13, textColor=NAVY, alignment=TA_CENTER))


def p(text, style="BodyGuide"):
    return Paragraph(text, styles[style])


def section(title, deck=None):
    out = [p(title, "SectionTitle"), HRFlowable(width="100%", thickness=1, color=LINE, spaceAfter=12)]
    if deck:
        out.append(p(deck))
    return out


def bullet(text):
    return p('<font color="#5945BF"><b>•</b></font>  ' + text)


def callout(label, body, bg=PURPLE_LIGHT):
    block = Table([[p(label, "TableBoldGuide")], [p(body, "CalloutGuide")]], colWidths=[178*mm])
    block.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), bg),
        ("BOX", (0, 0), (-1, -1), .6, LINE),
        ("LINEBEFORE", (0, 0), (0, -1), 3, PURPLE),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, 0), 9),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 10),
    ]))
    return block


def grid(headers, rows, widths):
    data = [[p(x, "TableHeadGuide") for x in headers]]
    for row in rows:
        data.append([p(str(x), "TableBoldGuide" if i == 0 else "TableGuide") for i, x in enumerate(row)])
    table = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, PALE]),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, -1), (-1, -1), .6, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    return table


def draw_page(canvas, doc):
    canvas.saveState()
    w, h = A4
    canvas.setFillColor(NAVY)
    canvas.rect(0, h - 10*mm, w, 10*mm, fill=1, stroke=0)
    canvas.setFillColor(TEAL)
    canvas.rect(0, h - 10*mm, 22*mm, 10*mm, fill=1, stroke=0)
    canvas.setStrokeColor(LINE)
    canvas.line(16*mm, 17*mm, w - 16*mm, 17*mm)
    canvas.setFont(NORMAL, 8)
    canvas.setFillColor(GREY)
    canvas.drawString(16*mm, 12*mm, "CIVIC SIGNAL  /  PROJECT & INTERVIEW GUIDE")
    canvas.drawRightString(w - 16*mm, 12*mm, f"{doc.page}")
    canvas.restoreState()


story = []

# Cover
story += [Spacer(1, 14*mm)]
logo = Image(str(ROOT / "public" / "civic-signal.png"), width=27*mm, height=27*mm)
story += [logo, Spacer(1, 12*mm)]
story += [p("PROJECT BRIEF  /  DECEMBER 2026", "CoverKicker"), p("Civic Signal", "CoverTitle")]
story += [p("A practical civic complaint intake and triage platform", "CoverDeck")]
story += [callout("THE SHORT PITCH", "Residents submit service reports with optional photo evidence. A trained classifier suggests a category; signed-in staff review, correct, and resolve reports. Next.js serves the portal and API, Neon Postgres stores reports and audit history, and verified commits reach Vercel through CI.")]
story += [Spacer(1, 13*mm)]
story += [grid(["LIVE PROJECT", "SOURCE & OPERATIONS"], [["<link href='https://civic-signal-blue.vercel.app/'>civic-signal-blue.vercel.app</link>", "<link href='https://github.com/shivam62028/Civic-Signal'>github.com/shivam62028/Civic-Signal</link>"]], [89*mm, 89*mm]), Spacer(1, 10*mm)]
story += [p("What this project demonstrates", "SubTitle")]
for item in ["Full-stack product design with an operational staff workflow.", "Offline ML training, honest evaluation, and lightweight production inference.", "Persistent data, API validation, deployment, CI, health checks, and rollback planning."]:
    story.append(bullet(item))
story += [Spacer(1, 6*mm), p("Scope: prototype staff workspace. It is not an official NYC service and does not dispatch complaints to city agencies.", "SmallGuide"), PageBreak()]

# Stack and architecture
story += section("01  Stack and architecture", "The project uses one Next.js application for the interface and API, with a managed Postgres database and an offline Python training workflow.")
story += [grid(["Layer", "Technology", "Why it is used"], [
    ["Interface", "Next.js 16, React 19, TypeScript", "One typed application for the dashboard and API; responsive staff workflow."],
    ["Styling", "Custom CSS, Tailwind", "Clear status hierarchy, mobile layout, and a consistent visual identity."],
    ["Database", "Neon Postgres", "Durable report records across server restarts and redeployments."],
    ["Data access", "Drizzle ORM, postgres.js", "Typed SQL operations in server-side API routes."],
    ["ML training", "Python, NumPy, scikit-learn", "Reproducible text feature extraction, fitting, and evaluation."],
    ["Delivery", "GitHub Actions, Vercel", "Lint, build, and smoke checks gate promotion to the release branch."],
], [28*mm, 55*mm, 95*mm]), Spacer(1, 9*mm)]
story += [p("Runtime path", "SubTitle")]
flow = grid(["1. Browser", "2. API", "3. Model", "4. Database"], [["React form and queue", "Next.js route validates input", "TypeScript scores frozen weights", "Neon stores the report"]], [44.5*mm]*4)
story += [flow, Spacer(1, 8*mm)]
story += [p("Training runs separately: the Python script reads the NYC 311 snapshot and exports a JSON model artifact. Production requests do not start Python or call Kaggle.")]
story += [callout("WHY ONE DEPLOYMENT?", "Vercel hosts the Next.js UI and API as one project. The <b>ml</b> directory contains training and audit scripts, not a second web service.", PALE), PageBreak()]

# lifecycle
story += section("02  Report lifecycle", "A report moves from intake to a suggested category, a possible-duplicate check, storage, and staff review.")
for head, body in [
    ("1  Intake and validation", "The resident form collects title, description, street address, and one of the five NYC boroughs. Email and a photo are optional. The API validates fields, file type, and size."),
    ("2  Routing", "The API scores the title plus description with the trained model. If its top score is below 45%, keyword rules supply the category and the report is flagged for review."),
    ("3  Duplicate flag", "The API compares the new report with the latest 200 records. Same-borough text overlap and an exact-address bonus produce a similarity score; 0.65 or above flags a possible duplicate."),
    ("4  Save and review", "Postgres stores a UUID, inputs, routing result, status, SLA deadline, evidence, and audit event. Signed-in staff can change status; administrators can also correct categories."),
]:
    story += [p(head, "SubTitle"), p(body)]
story += [Spacer(1, 3*mm), grid(["Endpoint", "What it does"], [
    ["GET /api/complaints", "Returns the newest 200 reports to authenticated workers."],
    ["POST /api/complaints", "Validates, classifies, checks duplicates, and inserts a report."],
    ["PATCH /api/complaints", "Role-checked category/status updates with audit and optional email."],
    ["POST /api/routing-preview", "Shows model, keyword, and portal routing without saving."],
    ["GET /api/health", "Checks database connectivity; returns 200 or 503."],
], [58*mm, 120*mm]), Spacer(1, 8*mm)]
story += [callout("HUMAN DECISION", "A low score, keyword fallback, <b>Other</b> category, or possible duplicate puts the report in Needs review. The portal does not automatically dispatch it.")]
story += [PageBreak()]

# ML
story += section("03  ML training and inference", "The trained model predicts one of seven categories: Roads, Sanitation, Noise, Streetlights, Water, Parks, or Other.")
story += [p("Training data", "SubTitle"), p("The training script reads a 200,000-request NYC 311 Kaggle snapshot dated November 3-21, 2026. It uses the structured <b>descriptor</b> as text and maps <b>complaint_type</b> to the seven labels. Location, closure notes, and other outcome fields are excluded from features.")]
story += [p("Features and estimator", "SubTitle"), p("Text is lowercased and tokenized into words and character trigrams. TF-IDF reduces the weight of common features. Logistic regression learns class weights. Version 3 uses C=4 and weights each descriptor/category pair by the fourth root of its request count, without extra class balancing.")]
story += [p("Production inference", "SubTitle"), p("The script exports vocabulary, IDF values, weights, and intercepts as JSON. TypeScript reconstructs the feature vector, computes seven class scores, and selects the top category inside the Next.js API. This avoids a separate Python inference server.")]
story += [p("Fallback and review policy", "SubTitle"), p("Below a 45% top model score, keyword rules provide a fallback. Reports with a score below 75%, an Other result, fallback routing, or a duplicate flag enter review. The displayed score is <b>not a calibrated probability</b>.")]
story += [Spacer(1, 5*mm), callout("IMPORTANT DISTRIBUTION SHIFT", "Training uses NYC's structured descriptor, while the live form scores a freeform title plus description. Results on historical 311 data therefore do not prove the same accuracy on resident-written narratives.", PALE), PageBreak()]

# evaluation
story += section("04  Evaluation: what the numbers mean", "Two request-level tests look strong, but a wording-grouped test exposes weaker generalization.")
story += [grid(["Evaluation", "Result", "Interpretation"], [
    ["Later Kaggle requests", "99.12% accuracy, 34,942 requests", "Temporal holdout after fitting on 165,058 earlier requests."],
    ["Independent later NYC 311 window", "98.50% model accuracy, 131,955 requests", "Filed November 22-December 5, 2026, after the training snapshot."],
    ["Deployed model + fallback policy", "98.48% accuracy", "The full routing decision, including keyword fallback."],
    ["Wording-grouped 5-fold test", "73.83% accuracy; 53.48% macro F1", "The same normalized descriptor stays in one fold."],
    ["Unseen wording in later window", "42 of 76 correct (55.26%)", "Small sample, but a warning about novel language."],
], [53*mm, 49*mm, 76*mm]), Spacer(1, 9*mm)]
story += [p("Why is there a gap?", "SubTitle"), p("The 311 dataset repeats many standardized descriptors. In the temporal test, 34,921 of 34,942 requests used wording that appeared in training. Accuracy on these repeated phrases should not be presented as accuracy on arbitrary new complaints.")]
story += [p("How to discuss metrics", "SubTitle")]
for item in ["Accuracy is the fraction of correct predictions; macro F1 gives each category equal weight and better reveals weak minority classes.", "The independent later window supports the frozen model's performance on later NYC 311 descriptors, not on real freeform residents' reports.", "The next evaluation should collect labeled live-form text, measure per-class precision/recall and calibration, and compare against the keyword baseline."]:
    story.append(bullet(item))
story += [Spacer(1, 5*mm), callout("INTERVIEW-SAFE CLAIM", "The deployed model scored 98.50% on a later NYC 311 request window, but wording reuse is high. On a wording-grouped benchmark it scored 73.83%. Freeform submissions need separate labeled evaluation.")]
story += [PageBreak()]

# data and devops
story += section("05  Data, delivery, and reliability")
story += [p("Postgres design", "SubTitle"), p("The complaints table stores original text and location, <b>suggested_category</b> and editable <b>category</b>, model version, score, status, possible duplicate ID, and timestamps. Keeping both categories preserves the distinction between model advice and staff decisions. The table is created on the first database request; versioned migrations are a planned improvement.")]
story += [p("Duplicate scoring", "SubTitle"), p("Only reports in the same borough are compared. After removing a small stop-word set, the rule computes token-set overlap (intersection / union), weighted by 0.65, and adds 0.35 for an exact address match. It flags rather than automatically merges reports.")]
story += [p("CI and CD", "SubTitle"), p("GitHub Actions runs <b>npm ci</b>, ESLint, a production build, and a Docker/Postgres integration smoke test. Only a passing main commit is promoted to <b>release</b>, the Vercel production branch. Protect release against direct pushes. Neon supplies <b>DATABASE_URL</b> outside Git.")]
story += [p("Monitoring and recovery", "SubTitle"), p("The <b>/api/health</b> route checks Postgres; a protected metrics endpoint feeds local Prometheus and Grafana. A daily Vercel job escalates overdue reports. Build and runtime logs live in Vercel. Code rollback does not reverse database writes or schema changes.")]
story += [Spacer(1, 5*mm), callout("CURRENT OPERATING LIMITS", "The UI reads only the newest 200 reports and filters them in the browser. Duplicate matching scans recent rows in application code. There is no automated uptime alert, backup drill, or migration pipeline yet.", PALE), PageBreak()]

# interview
story += section("06  Questions you should expect")
qa = [
    ("Why logistic regression rather than an LLM?", "For seven fixed categories, TF-IDF plus logistic regression is fast, inexpensive, reproducible, and deployable in the existing API. A stronger model would be justified by a labeled evaluation on real freeform text."),
    ("How did you guard against leakage?", "I excluded outcome fields, tested later dates, and ran grouped validation that prevents the same normalized descriptor appearing in train and test folds. The grouped test revealed the harder generalization problem."),
    ("What if the model is wrong?", "The suggestion and assigned category are stored separately. Staff can correct the category. Low-score, Other, fallback, and possible-duplicate reports are sent to review."),
    ("What if Neon is unavailable?", "The API returns an error rather than claiming a report was saved. /api/health returns 503. I would inspect Vercel runtime logs, integration status, and DATABASE_URL, then restore connectivity."),
    ("How would you scale this?", "Add indexed server-side pagination and search; narrow duplicate candidates in SQL or a search index; introduce migrations, API tests, monitoring, and alerting."),
    ("What is the biggest production gap?", "Real municipal integration and a labeled freeform evaluation remain. Worker authentication, roles, rate limits, and audit events are implemented, but secret rotation, migrations, backup drills, and release-branch protection still need an operating process."),
]
for question, answer in qa:
    story += [KeepTogether([p(question, "SubTitle"), p(answer)])]
story += [PageBreak()]

# next steps and references
story += section("07  Honest scope and next steps")
story += [p("What exists today", "SubTitle")]
for item in ["Resident and worker portals, signed worker sessions, roles, Postgres persistence, optional photo and email, SLA tracking, audit history, CI promotion, and monitoring configuration.", "A trained routing artifact, reproducible training script, development metrics, and an audit of the frozen TypeScript model on a later NYC 311 window."]:
    story.append(bullet(item))
story += [p("What is not built yet", "SubTitle")]
for item in ["No official city integration or automatic dispatch.", "Release branch protection, versioned schema migrations, external alert routing, and a database backup drill still need operational setup.", "No validated accuracy claim for arbitrary resident-written complaints; live staff corrections are feedback, not a held-out benchmark."]:
    story.append(bullet(item))
story += [Spacer(1, 6*mm), grid(["Repository path", "Purpose"], [
    ["app/page.tsx", "Portal, report queue, search, status, and submission form."],
    ["app/api/complaints/route.ts", "Report reads, validation, routing, duplicate check, and updates."],
    ["lib/routing-model.ts + .json", "TypeScript inference and frozen trained parameters."],
    ["ml/train_routing.py", "Training, temporal evaluation, and artifact export."],
    ["ml/audit_routing.py", "Later-window audit of the frozen runtime."],
    ["db/schema.ts; db/index.ts", "Postgres schema and connection."],
    [".github/workflows/ci.yml", "Install, lint, and build checks."],
    ["docs/operations.md", "Deploy, verify, troubleshoot, and rollback runbook."],
], [69*mm, 109*mm]), Spacer(1, 7*mm)]
story += [p("References", "SubTitle"), p("Source repository: <link href='https://github.com/shivam62028/Civic-Signal'>github.com/shivam62028/Civic-Signal</link><br/>Live portal: <link href='https://civic-signal-blue.vercel.app/'>civic-signal-blue.vercel.app</link><br/>Training snapshot: <link href='https://www.kaggle.com/datasets/samyakrajbayar/nyc-311-service-requests'>kaggle.com/datasets/samyakrajbayar/nyc-311-service-requests</link><br/>Later audit source: <link href='https://data.cityofnewyork.us/resource/erm2-nwe9.json'>data.cityofnewyork.us/resource/erm2-nwe9.json</link>", "SmallGuide")]

OUTPUT.parent.mkdir(parents=True, exist_ok=True)
doc = SimpleDocTemplate(str(OUTPUT), pagesize=A4, leftMargin=16*mm, rightMargin=16*mm,
                        topMargin=18*mm, bottomMargin=22*mm, title="Civic Signal - Project and Interview Guide",
                        author="Civic Signal", subject="Architecture, ML, DevOps, and interview guide")
doc.build(story, onFirstPage=draw_page, onLaterPages=draw_page)
print(OUTPUT)
