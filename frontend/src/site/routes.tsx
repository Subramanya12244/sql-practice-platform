import { matchPath, type Params } from "react-router-dom";
import type { ReactElement } from "react";
import type { PageData } from "./types";
import { getJSON, loadIndex, loadQuestion, loadSchema, loadTopics } from "./lib/data";
import { noteRouteFailure } from "./lib/chunkRecovery";
import { guideSlugs, loadAllGuides, loadCheatsheet, loadGuide, loadLesson, loadLessonSummaries, loadAllSets } from "./lib/content";
import { NotFoundPage } from "./pages/NotFoundPage";
import { learnTopicIds, loadLearnHub, loadLearnTopic } from "./lib/learnLoad";
import { LEARN_PATHS } from "./lib/learnPaths";
import { LazyThemeStudioPage } from "./components/theme/LazyThemeStudio";
import { loadVisualNotesPages, VisualNoteRoute, VisualNotesHubRoute } from "./components/vnotes/hub/LazyVisualNotes";
import { loadExercise, loadExerciseIndex } from "./lib/pyExercises";
// Phase 6 datasets UI: lazy pages behind thin route elements (hook; see docs/roadmap/PHASE6_DATASETS_UI_NOTES.md).
import { DatasetDetailRoute, DatasetsRoute, datasetDetailLoad, datasetDetailPaths, datasetsIndexLoad } from "./components/lab6/datasets/DatasetRoutes";
// Phase 6 lab UI: case studies, debugging challenges, pipeline playground (hook; see docs/roadmap/PHASE6_LAB_UI_NOTES.md).
import { LabCaseRoute, LabCasesRoute, LabDebugIndexRoute, LabDebugRoute, LabPipelineRoute, labCaseLoad, labCasePaths, labCasesLoad, labDebugIndexLoad, labDebugLoad, labDebugPaths, labPipelineLoad } from "./components/lab6/LabRoutes";
import { loadAllProjects, loadProject, loadProjectIndex } from "./lib/projects";
import { loadScenario, loadScenarioIndex } from "./lib/scenarios";
import { NORTHWIND_INFO, type DatasetInfo } from "./lib/datasets";
import {
  loadMap, loadMapIndex, loadNote, loadNoteIndex, loadPattern, loadPatternIndex, loadShortcutPage, loadShortcuts, mapsLinking,
} from "./lib/learning";
import { COMPANY_TYPES } from "./lib/career";
import { CURRICULUM, dayHref, findDay, linksFor, loadDay, type PathId } from "./lib/daily";
import { resolveLinks } from "./lib/dailyLinks";
import { lazyRoute } from "./lib/lazyPage";

// Route-level code splitting (audit F-01): every page below is its own chunk, preloaded by loadPage and before hydration.
// See lib/lazyPage.tsx. A new page: add one line here and use it in the table as before.
const HomePage = lazyRoute(() => import("./pages/HomePage"), (m) => m.HomePage);
const QuestionsPage = lazyRoute(() => import("./pages/QuestionsPage"), (m) => m.QuestionsPage);
const TopicPage = lazyRoute(() => import("./pages/TopicPage"), (m) => m.TopicPage);
const QuestionPage = lazyRoute(() => import("./pages/QuestionPage"), (m) => m.QuestionPage);
const ConceptsPage = lazyRoute(() => import("./pages/ConceptsPage"), (m) => m.ConceptsPage);
const GuidePage = lazyRoute(() => import("./pages/GuidePage"), (m) => m.GuidePage);
const FlashcardsPage = lazyRoute(() => import("./pages/FlashcardsPage"), (m) => m.FlashcardsPage);
const CheatsheetPage = lazyRoute(() => import("./pages/CheatsheetPage"), (m) => m.CheatsheetPage);
const PerformancePage = lazyRoute(() => import("./pages/PerformancePage"), (m) => m.PerformancePage);
const MistakeNotebookPage = lazyRoute(() => import("./pages/MistakeNotebookPage"), (m) => m.MistakeNotebookPage);
const EtlBuilderPage = lazyRoute(() => import("./pages/EtlBuilderPage"), (m) => m.EtlBuilderPage);
const DagSimulatorPage = lazyRoute(() => import("./pages/DagSimulatorPage"), (m) => m.DagSimulatorPage);
const SchemaDesignerPage = lazyRoute(() => import("./pages/SchemaDesignerPage"), (m) => m.SchemaDesignerPage);
const DeScenariosPage = lazyRoute(() => import("./pages/GuidedLabPages"), (m) => m.DeScenariosPage);
const DqExercisesPage = lazyRoute(() => import("./pages/GuidedLabPages"), (m) => m.DqExercisesPage);
const ProgressPage = lazyRoute(() => import("./pages/ProgressPage"), (m) => m.ProgressPage);
const SchemaPage = lazyRoute(() => import("./pages/SchemaPage"), (m) => m.SchemaPage);
const MockInterviewPage = lazyRoute(() => import("./pages/MockInterviewPage"), (m) => m.MockInterviewPage);
const AssessmentPracticePage = lazyRoute(() => import("./pages/AssessmentPracticePage"), (m) => m.AssessmentPracticePage);
const PlaygroundPage = lazyRoute(() => import("./pages/PlaygroundPage"), (m) => m.PlaygroundPage);
const AccountPage = lazyRoute(() => import("./pages/AuthPages"), (m) => m.AccountPage);
const LoginPage = lazyRoute(() => import("./pages/AuthPages"), (m) => m.LoginPage);
const ResetPasswordPage = lazyRoute(() => import("./pages/AuthPages"), (m) => m.ResetPasswordPage);
const SignupPage = lazyRoute(() => import("./pages/AuthPages"), (m) => m.SignupPage);
const AdminPage = lazyRoute(() => import("./pages/AdminPage"), (m) => m.AdminPage);
const DashboardPage = lazyRoute(() => import("./pages/LearnPages"), (m) => m.DashboardPage);
const LessonPage = lazyRoute(() => import("./pages/LearnPages"), (m) => m.LessonPage);
const LearnHubPage = lazyRoute(() => import("./pages/LearnHubPages"), (m) => m.LearnHubPage);
const LearnPathPage = lazyRoute(() => import("./pages/LearnHubPages"), (m) => m.LearnPathPage);
const LearnTopicPage = lazyRoute(() => import("./pages/LearnHubPages"), (m) => m.LearnTopicPage);
const ReviewPage = lazyRoute(() => import("./pages/ReviewPage"), (m) => m.ReviewPage);
const NotePage = lazyRoute(() => import("./pages/NotesPages"), (m) => m.NotePage);
const NotesIndexPage = lazyRoute(() => import("./pages/NotesPages"), (m) => m.NotesIndexPage);
const PatternPage = lazyRoute(() => import("./pages/PatternsPages"), (m) => m.PatternPage);
const PatternsIndexPage = lazyRoute(() => import("./pages/PatternsPages"), (m) => m.PatternsIndexPage);
const ShortcutDocPage = lazyRoute(() => import("./pages/ShortcutsPages"), (m) => m.ShortcutDocPage);
const ShortcutsPage = lazyRoute(() => import("./pages/ShortcutsPages"), (m) => m.ShortcutsPage);
const MindMapPage = lazyRoute(() => import("./pages/MindMapPages"), (m) => m.MindMapPage);
const MindMapsIndexPage = lazyRoute(() => import("./pages/MindMapPages"), (m) => m.MindMapsIndexPage);
const QueryVisualizerPage = lazyRoute(() => import("./pages/QueryVisualizerPage"), (m) => m.QueryVisualizerPage);
const WorkspacePage = lazyRoute(() => import("./pages/WorkspacePage"), (m) => m.WorkspacePage);
const ApiVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.ApiVisualPage);
const BusinessVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.BusinessVisualPage);
const ChartsVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.ChartsVisualPage);
const DataVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.DataVisualPage);
const EtlVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.EtlVisualPage);
const ExcelVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.ExcelVisualPage);
const GitVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.GitVisualPage);
const GraphVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.GraphVisualPage);
const InterviewVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.InterviewVisualPage);
const LinuxVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.LinuxVisualPage);
const PythonVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.PythonVisualPage);
const StatsVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.StatsVisualPage);
const TreeVisualPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.TreeVisualPage);
const VisualHubPage = lazyRoute(() => import("./pages/VisualPages"), (m) => m.VisualHubPage);
const SolutionComparisonPage = lazyRoute(() => import("./pages/SolutionComparisonPage"), (m) => m.SolutionComparisonPage);
const ReadinessPage = lazyRoute(() => import("./pages/ReadinessPage"), (m) => m.ReadinessPage);
const TutorPage = lazyRoute(() => import("./pages/TutorPage"), (m) => m.TutorPage);
const HistoryPage = lazyRoute(() => import("./pages/HistoryPage"), (m) => m.HistoryPage);
const StudyNotesPage = lazyRoute(() => import("./pages/StudyNotesPage"), (m) => m.StudyNotesPage);
const CustomQuestionPage = lazyRoute(() => import("./pages/CustomQuestionPage"), (m) => m.CustomQuestionPage);
const AssessmentsPage = lazyRoute(() => import("./pages/AssessmentsPage"), (m) => m.AssessmentsPage);
const DebugLabPage = lazyRoute(() => import("./pages/DebugLabPage"), (m) => m.DebugLabPage);
const DebugCenterPage = lazyRoute(() => import("./pages/DebugCenterPage"), (m) => m.DebugCenterPage);
const PortfolioExportPage = lazyRoute(() => import("./pages/PortfolioExportPage"), (m) => m.PortfolioExportPage);
const PythonAssessmentPage = lazyRoute(() => import("./pages/PythonAssessmentPage"), (m) => m.PythonAssessmentPage);
const DataGeneratorPage = lazyRoute(() => import("./pages/DataGeneratorPage"), (m) => m.DataGeneratorPage);
const DataEngineeringPage = lazyRoute(() => import("./pages/DataEngineeringPage"), (m) => m.DataEngineeringPage);
const SettingsPage = lazyRoute(() => import("./pages/SettingsPage"), (m) => m.SettingsPage);
const MotionStudioRoute = lazyRoute(() => import("./pages/MotionStudioRoute"), (m) => m.MotionStudioRoute);
const PythonExercisePage = lazyRoute(() => import("./pages/PythonPracticePages"), (m) => m.PythonExercisePage);
const PythonPracticeIndexPage = lazyRoute(() => import("./pages/PythonPracticePages"), (m) => m.PythonPracticeIndexPage);
const ProjectPage = lazyRoute(() => import("./pages/ProjectsPages"), (m) => m.ProjectPage);
const ProjectsIndexPage = lazyRoute(() => import("./pages/ProjectsPages"), (m) => m.ProjectsIndexPage);
const DataQualityPage = lazyRoute(() => import("./pages/DataQualityPage"), (m) => m.DataQualityPage);
const DataProfilerPage = lazyRoute(() => import("./pages/DataProfilerPage"), (m) => m.DataProfilerPage);
const ScenarioPage = lazyRoute(() => import("./pages/ScenarioPages"), (m) => m.ScenarioPage);
const ScenariosPage = lazyRoute(() => import("./pages/ScenarioPages"), (m) => m.ScenariosPage);
const ChallengePage = lazyRoute(() => import("./pages/CommunityPages"), (m) => m.ChallengePage);
const LeaderboardPage = lazyRoute(() => import("./pages/CommunityPages"), (m) => m.LeaderboardPage);
const ProfilePage = lazyRoute(() => import("./pages/CommunityPages"), (m) => m.ProfilePage);
const InterviewSetPage = lazyRoute(() => import("./pages/InterviewSetPages"), (m) => m.InterviewSetPage);
const InterviewSetsPage = lazyRoute(() => import("./pages/InterviewSetPages"), (m) => m.InterviewSetsPage);
const AchievementsPage = lazyRoute(() => import("./pages/AchievementsPage"), (m) => m.AchievementsPage);
const AnswerPracticePage = lazyRoute(() => import("./pages/CareerPages"), (m) => m.AnswerPracticePage);
const CareerPage = lazyRoute(() => import("./pages/CareerPages"), (m) => m.CareerPage);
const CompanyPrepPage = lazyRoute(() => import("./pages/CareerPages"), (m) => m.CompanyPrepPage);
const PlannerPage = lazyRoute(() => import("./pages/CareerPages"), (m) => m.PlannerPage);
const PortfolioPage = lazyRoute(() => import("./pages/CareerPages"), (m) => m.PortfolioPage);
const DailyLessonPage = lazyRoute(() => import("./pages/DailyPages"), (m) => m.DailyLessonPage);
const DailyPage = lazyRoute(() => import("./pages/DailyPages"), (m) => m.DailyPage);
const PlacementPage = lazyRoute(() => import("./pages/PlacementPage"), (m) => m.PlacementPage);
// Knowledge Library (Agent B): one lazy chunk; the registry and the generated index load only through import() in load()/paths().
const KnowledgeLibraryHubPage = lazyRoute(() => import("./pages/KnowledgeLibraryPages"), (m) => m.KnowledgeLibraryHubPage);
const KnowledgeLibrarySubjectPage = lazyRoute(() => import("./pages/KnowledgeLibraryPages"), (m) => m.KnowledgeLibrarySubjectPage);
const KnowledgeLibraryNotePage = lazyRoute(() => import("./pages/KnowledgeLibraryPages"), (m) => m.KnowledgeLibraryNotePage);
const klib = () => import("./lib/klib/registry");
// Dual-format library (Agent B): one lazy chunk; the dual registry (and note modules) load only through import() in load()/paths().
const HandwrittenPage = lazyRoute(() => import("./pages/HandwrittenPages"), (m) => m.HandwrittenPage);
const HandwrittenBothPage = lazyRoute(() => import("./pages/HandwrittenPages"), (m) => m.HandwrittenBothPage);
const dualPage = () => import("./lib/dual/registry");

export interface SiteRoute {
  path: string;
  element: ReactElement;
  load: (params: Params) => Promise<PageData | null>;
  /** Concrete paths to prerender for this route. */
  paths: () => Promise<string[]>;
}

const base = async (): Promise<PageData> => ({ index: await loadIndex(), topics: await loadTopics() });
const datasetList = async (): Promise<DatasetInfo[]> => [
  NORTHWIND_INFO,
  ...(await getJSON<Omit<DatasetInfo, "kind">[]>("/data/datasets/index.json")).map((d) => ({ ...d, kind: "builtin" as const })),
];
const guideLinks = async () => (await loadAllGuides()).map(({ slug, title, description }) => ({ slug, title, description }));
/** Summaries every learning page needs for cross-links. */
const library = async () => ({ notes: await loadNoteIndex(), patterns: await loadPatternIndex(), mindmaps: await loadMapIndex() });
const one = (p: string) => async () => [p];
/** Notes, sets, scenarios, exercises and projects: everything the career pages link to or plan with. */
const careerData = async (): Promise<PageData> => {
  const [b, notes, sets, scenarios, exercises, projects, all] = await Promise.all([
    base(), loadNoteIndex(), loadAllSets(), loadScenarioIndex(), loadExerciseIndex(), loadProjectIndex(), loadAllProjects(),
  ]);
  return {
    ...b, notes, scenarios, exercises, projects,
    sets: sets.map(({ slug, title, description }) => ({ slug, title, description })),
    planSets: sets.map(({ slug, questions }) => ({ slug, questions })),
    projectTasks: all.map((p) => ({ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type }) as never) })),
  };
};

/** One Daily Learning day: its lesson (if written) and links into existing notes, questions and projects. */
const dailyDay = async (path: PathId, n: string | undefined): Promise<PageData | null> => {
  const day = findDay(path, Number(n));
  if (!day) return null;
  const dailyContent = await loadDay(day.id);
  return { ...(await base()), dailyContent, dailyLinks: await resolveLinks(linksFor(day, dailyContent)) };
};

export const routes: SiteRoute[] = [
  { path: "/daily", element: <DailyPage />, load: base, paths: one("/daily") },
  // Placement check: grades real questions and exercises in the browser, so it needs the exercise index and the schema.
  { path: "/daily/placement", element: <PlacementPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex(), schema: await loadSchema() }), paths: one("/daily/placement") },
  {
    path: "/daily/day/:n",
    element: <DailyLessonPage />,
    load: (params) => dailyDay("common", params.n),
    paths: async () => CURRICULUM.days.filter((d) => d.path === "common").map(dayHref),
  },
  {
    path: "/daily/:path/day/:n",
    element: <DailyLessonPage />,
    load: (params) => (params.path === "analyst" || params.path === "engineer" ? dailyDay(params.path, params.n) : Promise.resolve(null)),
    paths: async () => CURRICULUM.days.filter((d) => d.path !== "common").map(dayHref),
  },
  {
    path: "/",
    element: <HomePage />,
    load: async () => ({
      ...(await base()),
      exercises: await loadExerciseIndex(),
      projects: await loadProjectIndex(),
      projectTasks: (await loadAllProjects()).map((p) => ({ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type, title: t.title }) as never) })),
    }),
    paths: one("/"),
  },
  { path: "/portfolio/export", element: <PortfolioExportPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/portfolio/export") },
  { path: "/debug-lab", element: <DebugLabPage />, load: base, paths: one("/debug-lab") },
  { path: "/assessments", element: <AssessmentsPage />, load: base, paths: one("/assessments") },
  { path: "/questions/custom", element: <CustomQuestionPage />, load: base, paths: one("/questions/custom") },
  { path: "/questions", element: <QuestionsPage />, load: base, paths: one("/questions") },
  {
    path: "/questions/:slug",
    element: <QuestionPage />,
    load: async ({ slug }) => {
      const data = await base();
      if (!data.index.some((q) => q.slug === slug)) return null;
      const question = await loadQuestion(slug!);
      // Notes that teach this question, so the page links back into theory.
      const notes = (await loadNoteIndex()).filter((n) => n.questions.includes(question.number));
      const patterns = (await loadPatternIndex()).filter((p) => p.questions.includes(question.number));
      return { ...data, question, schema: await loadSchema(), notes, patterns };
    },
    paths: async () => (await loadIndex()).map((q) => `/questions/${q.slug}`),
  },
  {
    path: "/topics/:slug",
    element: <TopicPage />,
    load: async ({ slug }) => {
      const data = await base();
      return data.topics.some((t) => t.slug === slug) ? data : null;
    },
    paths: async () => (await loadTopics()).map((t) => `/topics/${t.slug}`),
  },
  {
    path: "/concepts",
    element: <ConceptsPage />,
    load: async () => ({
      ...(await base()),
      guides: (await loadAllGuides()).map(({ slug, title, description }) => ({ slug, title, description })),
    }),
    paths: one("/concepts"),
  },
  {
    path: "/concepts/:slug",
    element: <GuidePage />,
    load: async ({ slug }) => {
      const guide = await loadGuide(slug!);
      if (!guide) return null;
      const all = await loadAllGuides();
      return {
        ...(await base()),
        guide,
        guides: all.map(({ slug, title, description }) => ({ slug, title, description })),
      };
    },
    paths: async () => guideSlugs().map((s) => `/concepts/${s}`),
  },
  { path: "/flashcards", element: <FlashcardsPage />, load: base, paths: one("/flashcards") },
  {
    path: "/cheatsheet",
    element: <CheatsheetPage />,
    load: async () => ({ ...(await base()), cheatsheet: await loadCheatsheet() }),
    paths: one("/cheatsheet"),
  },
  { path: "/progress", element: <ProgressPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/progress") },
  {
    path: "/analytics",
    element: <PerformancePage />,
    load: async () => ({
      ...(await base()), exercises: await loadExerciseIndex(), projects: await loadProjectIndex(),
      projectTasks: (await loadAllProjects()).map((p) => ({ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type, title: t.title }) as never) })),
    }),
    paths: one("/analytics"),
  },
  { path: "/mistakes", element: <MistakeNotebookPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/mistakes") },
  { path: "/etl-builder", element: <EtlBuilderPage />, load: base, paths: one("/etl-builder") },
  { path: "/dag-simulator", element: <DagSimulatorPage />, load: base, paths: one("/dag-simulator") },
  { path: "/schema-designer", element: <SchemaDesignerPage />, load: base, paths: one("/schema-designer") },
  { path: "/dq-exercises", element: <DqExercisesPage />, load: base, paths: one("/dq-exercises") },
  { path: "/de-scenarios", element: <DeScenariosPage />, load: base, paths: one("/de-scenarios") },
  { path: "/review", element: <ReviewPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/review") },
  { path: "/challenge", element: <ChallengePage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/challenge") },
  { path: "/leaderboard", element: <LeaderboardPage />, load: base, paths: one("/leaderboard") },
  { path: "/profile", element: <ProfilePage />, load: async () => ({ ...(await base()), projects: await loadProjectIndex() }), paths: one("/profile") },
  {
    path: "/schema",
    element: <SchemaPage />,
    load: async () => ({ ...(await base()), schema: await loadSchema() }),
    paths: one("/schema"),
  },
  {
    path: "/playground",
    element: <PlaygroundPage />,
    load: async () => ({ ...(await base()), schema: await loadSchema() }),
    paths: one("/playground"),
  },
  {
    path: "/mock-interview",
    element: <MockInterviewPage />,
    load: async () => ({ ...(await base()), schema: await loadSchema() }),
    paths: one("/mock-interview"),
  },
  {
    path: "/assessment/practice",
    element: <AssessmentPracticePage />,
    load: async () => ({ ...(await base()), exercises: await loadExerciseIndex(), schema: await loadSchema() }),
    paths: one("/assessment/practice"),
  },
  // The learning hub: paths, topic library, curriculum roadmap. The personal dashboard that used to be here is /dashboard.
  {
    path: "/learn",
    element: <LearnHubPage />,
    load: async () => ({ ...(await base()), learnHub: await loadLearnHub() }),
    paths: one("/learn"),
  },
  {
    path: "/dashboard",
    element: <DashboardPage />,
    load: async () => ({
      ...(await base()), ...(await library()), lessons: await loadLessonSummaries(), exercises: await loadExerciseIndex(), projects: await loadProjectIndex(),
      projectTasks: (await loadAllProjects()).map((p) => ({ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type }) as never) })),
    }),
    paths: one("/dashboard"),
  },
  {
    path: "/learn/path/:id",
    element: <LearnPathPage />,
    load: async ({ id }) => (LEARN_PATHS.some((p) => p.id === id) ? { ...(await base()), learnHub: await loadLearnHub() } : null),
    paths: async () => LEARN_PATHS.map((p) => `/learn/path/${p.id}`),
  },
  {
    path: "/learn/topic/:slug",
    element: <LearnTopicPage />,
    load: async ({ slug }) => {
      const learnTopic = await loadLearnTopic(slug!);
      return learnTopic ? { ...(await base()), learnTopic } : null;
    },
    paths: async () => (await learnTopicIds()).map((id) => `/learn/topic/${id}`),
  },
  {
    path: "/learn/:slug",
    element: <LessonPage />,
    load: async ({ slug }) => {
      const lesson = await loadLesson(slug!);
      return lesson ? { ...(await base()), lesson, lessons: await loadLessonSummaries() } : null;
    },
    paths: async () => (await loadLessonSummaries()).map((l) => `/learn/${l.slug}`),
  },
  {
    path: "/interview",
    element: <InterviewSetsPage />,
    load: async () => ({ ...(await base()), sets: (await loadAllSets()).map(({ slug, title, description }) => ({ slug, title, description })) }),
    paths: one("/interview"),
  },
  {
    path: "/interview/:slug",
    element: <InterviewSetPage />,
    load: async ({ slug }) => {
      const set = (await loadAllSets()).find((s) => s.slug === slug);
      return set ? { ...(await base()), set } : null;
    },
    paths: async () => (await loadAllSets()).map((s) => `/interview/${s.slug}`),
  },
  { path: "/notes", element: <NotesIndexPage />, load: async () => ({ ...(await base()), notes: await loadNoteIndex() }), paths: one("/notes") },
  {
    path: "/notes/:slug",
    element: <NotePage />,
    load: async ({ slug }) => {
      const note = await loadNote(slug!);
      if (!note) return null;
      // PY-013: only the practice this note points to is added to the page data, not the whole project and problem libraries.
      const [projects, exercises] = await Promise.all([loadProjectIndex(), loadExerciseIndex()]);
      return {
        ...(await base()), ...(await library()), guides: await guideLinks(), note, relatedMaps: await mapsLinking("note", note.slug),
        projects: projects.filter((p) => note.projects.includes(p.slug)), exercises: exercises.filter((e) => e.topic === note.slug),
      };
    },
    paths: async () => (await loadNoteIndex()).map((n) => `/notes/${n.slug}`),
  },
  { path: "/patterns", element: <PatternsIndexPage />, load: async () => ({ ...(await base()), patterns: await loadPatternIndex() }), paths: one("/patterns") },
  {
    path: "/patterns/:slug",
    element: <PatternPage />,
    load: async ({ slug }) => {
      const pattern = await loadPattern(slug!);
      if (!pattern) return null;
      return { ...(await base()), ...(await library()), guides: await guideLinks(), pattern, relatedMaps: await mapsLinking("pattern", pattern.slug) };
    },
    paths: async () => (await loadPatternIndex()).map((p) => `/patterns/${p.slug}`),
  },
  {
    path: "/shortcuts",
    element: <ShortcutsPage />,
    load: async () => ({ ...(await base()), notes: await loadNoteIndex(), shortcuts: await loadShortcuts() }),
    paths: one("/shortcuts"),
  },
  {
    path: "/shortcuts/:slug",
    element: <ShortcutDocPage />,
    load: async ({ slug }) => {
      const shortcutPage = await loadShortcutPage(slug!);
      return shortcutPage ? { ...(await base()), shortcutPage } : null;
    },
    paths: async () => ["/shortcuts/comparisons", "/shortcuts/interview-revision"],
  },
  { path: "/mindmaps", element: <MindMapsIndexPage />, load: async () => ({ ...(await base()), mindmaps: await loadMapIndex() }), paths: one("/mindmaps") },
  {
    path: "/mindmaps/:slug",
    element: <MindMapPage />,
    load: async ({ slug }) => {
      const mindmap = await loadMap(slug!);
      return mindmap ? { ...(await base()), ...(await library()), mindmap } : null;
    },
    paths: async () => (await loadMapIndex()).map((m) => `/mindmaps/${m.slug}`),
  },
  { path: "/visual", element: <VisualHubPage />, load: base, paths: one("/visual") },
  { path: "/visual/python", element: <PythonVisualPage />, load: base, paths: one("/visual/python") },
  { path: "/visual/data", element: <DataVisualPage />, load: base, paths: one("/visual/data") },
  { path: "/visual/api", element: <ApiVisualPage />, load: base, paths: one("/visual/api") },
  { path: "/visual/etl", element: <EtlVisualPage />, load: base, paths: one("/visual/etl") },
  { path: "/visual/charts", element: <ChartsVisualPage />, load: base, paths: one("/visual/charts") },
  { path: "/visual/tree", element: <TreeVisualPage />, load: base, paths: one("/visual/tree") },
  { path: "/visual/graph", element: <GraphVisualPage />, load: base, paths: one("/visual/graph") },
  { path: "/visual/excel", element: <ExcelVisualPage />, load: base, paths: one("/visual/excel") },
  { path: "/visual/linux", element: <LinuxVisualPage />, load: base, paths: one("/visual/linux") },
  { path: "/visual/git", element: <GitVisualPage />, load: base, paths: one("/visual/git") },
  { path: "/visual/stats", element: <StatsVisualPage />, load: base, paths: one("/visual/stats") },
  { path: "/visual/business", element: <BusinessVisualPage />, load: base, paths: one("/visual/business") },
  { path: "/visual/interview", element: <InterviewVisualPage />, load: base, paths: one("/visual/interview") },
  { path: "/workspace", element: <WorkspacePage />, load: base, paths: one("/workspace") },
  { path: "/query-visualizer", element: <QueryVisualizerPage />, load: base, paths: one("/query-visualizer") },
  { path: "/solution-comparison", element: <SolutionComparisonPage />, load: base, paths: one("/solution-comparison") },
  { path: "/readiness", element: <ReadinessPage />, load: async () => ({ ...(await base()), notes: await loadNoteIndex() }), paths: one("/readiness") },
  {
    path: "/ai-tutor",
    element: <TutorPage />,
    load: async () => ({ ...(await base()), notes: await loadNoteIndex(), schema: await loadSchema() }),
    paths: one("/ai-tutor"),
  },
  { path: "/data-generator", element: <DataGeneratorPage />, load: base, paths: one("/data-generator") },
  {
    path: "/data-engineering",
    element: <DataEngineeringPage />,
    load: async () => ({ ...(await base()), notes: await loadNoteIndex(), mindmaps: await loadMapIndex() }),
    paths: one("/data-engineering"),
  },
  {
    path: "/achievements",
    element: <AchievementsPage />,
    load: async () => ({ ...(await base()), projectTasks: (await loadAllProjects()).map((p) => ({ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type }) as never) })) }),
    paths: one("/achievements"),
  },
  { path: "/career", element: <CareerPage />, load: base, paths: one("/career") },
  { path: "/career/planner", element: <PlannerPage />, load: careerData, paths: one("/career/planner") },
  { path: "/career/companies", element: <CompanyPrepPage />, load: careerData, paths: one("/career/companies") },
  {
    path: "/career/companies/:id",
    element: <CompanyPrepPage />,
    load: async ({ id }) => (COMPANY_TYPES.some((c) => c.id === id) ? careerData() : null),
    paths: async () => COMPANY_TYPES.map((c) => `/career/companies/${c.id}`),
  },
  { path: "/career/answers", element: <AnswerPracticePage />, load: base, paths: one("/career/answers") },
  { path: "/portfolio", element: <PortfolioPage />, load: careerData, paths: one("/portfolio") },
  { path: "/settings", element: <SettingsPage />, load: base, paths: one("/settings") },
  { path: "/settings/theme", element: <LazyThemeStudioPage />, load: base, paths: one("/settings/theme") },
  { path: "/settings/motion", element: <MotionStudioRoute />, load: base, paths: one("/settings/motion") },
  { path: "/data-quality", element: <DataQualityPage />, load: base, paths: one("/data-quality") },
  { path: "/data-profiler", element: <DataProfilerPage />, load: base, paths: one("/data-profiler") },
  { path: "/datasets", element: <DatasetsRoute />, load: () => datasetsIndexLoad(base), paths: one("/datasets") },
  { path: "/datasets/:slug", element: <DatasetDetailRoute />, load: ({ slug }) => datasetDetailLoad(base, slug), paths: datasetDetailPaths },
  { path: "/lab/cases", element: <LabCasesRoute />, load: () => labCasesLoad(base), paths: one("/lab/cases") },
  { path: "/lab/cases/:id", element: <LabCaseRoute />, load: ({ id }) => labCaseLoad(base, id), paths: labCasePaths },
  { path: "/lab/debug", element: <LabDebugIndexRoute />, load: () => labDebugIndexLoad(base), paths: one("/lab/debug") },
  { path: "/lab/debug/:id", element: <LabDebugRoute />, load: ({ id }) => labDebugLoad(base, id), paths: labDebugPaths },
  { path: "/lab/pipeline", element: <LabPipelineRoute />, load: () => labPipelineLoad(base), paths: one("/lab/pipeline") },
  // Agent B guest edit (D13): `/lab`, the Labs index built from the nav data. Lazy like every page; declared inline to stay one entry.
  ((LabIndexPage) => ({ path: "/lab", element: <LabIndexPage />, load: base, paths: one("/lab") }))(lazyRoute(() => import("./pages/LabIndexPage"), (m) => m.LabIndexPage)),
  {
    path: "/projects-lab",
    element: <ProjectsIndexPage />,
    load: async () => ({
      ...(await base()),
      projects: await loadProjectIndex(),
      projectTasks: (await loadAllProjects()).map((p) => ({ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type, title: t.title }) as never) })),
    }),
    paths: one("/projects-lab"),
  },
  {
    path: "/projects-lab/:slug",
    element: <ProjectPage />,
    load: async ({ slug }) => {
      const project = await loadProject(slug!);
      // E-01 / D9 (guest edit, agent E): the page data carries no reference solutions, hidden tests or decision answers.
      const { publicProject } = await import("./lib/projects");
      return project ? { ...(await base()), project: publicProject(project), notes: await loadNoteIndex() } : null;
    },
    paths: async () => (await loadProjectIndex()).map((p) => `/projects-lab/${p.slug}`),
  },
  { path: "/practice/python/assessment", element: <PythonAssessmentPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/practice/python/assessment") },
  // Visual Notes (Agent D): the registry and the pages chunk load lazily; load() awaits the chunk so SSR and client navigation render it.
  {
    path: "/visual-notes",
    element: <VisualNotesHubRoute />,
    load: async () => {
      const [b, reg] = await Promise.all([base(), import("./lib/vnotes/registry"), loadVisualNotesPages()]);
      return { ...b, vnotes: await reg.listNotes() };
    },
    paths: one("/visual-notes"),
  },
  {
    path: "/visual-notes/:kind/:key",
    element: <VisualNoteRoute />,
    load: async ({ kind, key }) => {
      const vnote = await (await import("./lib/vnotes/registry")).loadNote(kind!, key!);
      if (!vnote) return null;
      const [b] = await Promise.all([base(), loadVisualNotesPages()]);
      return { ...b, vnote };
    },
    paths: async () => (await (await import("./lib/vnotes/registry")).listNotes()).map((n) => n.href),
  },
  // Knowledge Library (Agent B): hub, subject landing, concept note (published notes only; unknown subject or id is a 404).
  {
    path: "/knowledge-library",
    element: <KnowledgeLibraryHubPage />,
    load: async () => {
      const [b, reg] = await Promise.all([base(), klib()]);
      const klibSummary = await reg.listSummary();
      return klibSummary ? { ...b, klibSummary } : null;
    },
    paths: one("/knowledge-library"),
  },
  {
    path: "/knowledge-library/:subject",
    element: <KnowledgeLibrarySubjectPage />,
    load: async ({ subject }) => {
      const klibSubject = await (await klib()).subjectPageData(subject ?? "");
      return klibSubject ? { ...(await base()), klibSubject } : null;
    },
    paths: async () => (await (await klib()).libraryPaths()).filter((p) => p.split("/").length === 3),
  },
  {
    path: "/knowledge-library/:subject/:id",
    element: <KnowledgeLibraryNotePage />,
    load: async ({ subject, id }) => {
      const page = await (await klib()).notePageData(subject ?? "", id ?? "");
      return page ? { ...(await base()), klibNote: page.note, klibRefs: page.refs } : null;
    },
    paths: async () => (await (await klib()).libraryPaths()).filter((p) => p.split("/").length === 4),
  },
  {
    path: "/handwritten/:type/:ref",
    element: <HandwrittenPage />,
    load: async ({ type, ref }) => {
      const page = await (await dualPage()).handwrittenPageData(type ?? "", ref ?? "", false);
      return page ? { ...(await base()), ...page } : null;
    },
    paths: async () => (await (await dualPage()).dualPaths()).filter((p) => !p.endsWith("/both")),
  },
  {
    path: "/handwritten/:type/:ref/both",
    element: <HandwrittenBothPage />,
    load: async ({ type, ref }) => {
      const page = await (await dualPage()).handwrittenPageData(type ?? "", ref ?? "", true);
      return page ? { ...(await base()), ...page } : null;
    },
    paths: async () => (await (await dualPage()).dualPaths()).filter((p) => p.endsWith("/both")),
  },
  { path: "/study-notes", element: <StudyNotesPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/study-notes") },
  { path: "/history", element: <HistoryPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/history") },
  { path: "/practice/python", element: <PythonPracticeIndexPage />, load: async () => ({ ...(await base()), exercises: await loadExerciseIndex() }), paths: one("/practice/python") },
  {
    path: "/practice/python/:slug",
    element: <PythonExercisePage />,
    load: async ({ slug }) => {
      const exercise = await loadExercise(slug!);
      return exercise ? { ...(await base()), exercise, notes: await loadNoteIndex(), exercises: await loadExerciseIndex() } : null;
    },
    paths: async () => (await loadExerciseIndex()).map((e) => `/practice/python/${e.slug}`),
  },
  {
    path: "/scenarios",
    element: <ScenariosPage />,
    load: async () => ({ ...(await base()), scenarios: await loadScenarioIndex(), datasets: await datasetList() }),
    paths: one("/scenarios"),
  },
  {
    path: "/scenarios/:slug",
    element: <ScenarioPage />,
    load: async ({ slug }) => {
      const scenario = await loadScenario(slug!);
      return scenario ? { ...(await base()), scenario, datasets: await datasetList(), notes: await loadNoteIndex() } : null;
    },
    paths: async () => (await loadScenarioIndex()).map((s) => `/scenarios/${s.slug}`),
  },
  // Account pages render a shell at build time; everything else happens in the browser.
  { path: "/login", element: <LoginPage />, load: base, paths: one("/login") },
  { path: "/signup", element: <SignupPage />, load: base, paths: one("/signup") },
  { path: "/account", element: <AccountPage />, load: base, paths: one("/account") },
  { path: "/reset-password", element: <ResetPasswordPage />, load: base, paths: one("/reset-password") },
  { path: "/admin", element: <AdminPage />, load: async () => ({ ...(await base()), projects: await loadProjectIndex(), exercises: await loadExerciseIndex() }), paths: one("/admin") },
  { path: "/debug", element: <DebugCenterPage />, load: base, paths: one("/debug") },
];

export const notFoundRoute: SiteRoute = {
  path: "*",
  element: <NotFoundPage />,
  load: base,
  paths: one("/404"),
};

export function matchRoute(pathname: string): { route: SiteRoute; params: Params } {
  const clean = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  for (const route of routes) {
    const m = matchPath(route.path, clean);
    if (m) return { route, params: m.params };
  }
  return { route: notFoundRoute, params: {} };
}

/** Load the chunk of a lazy route element (lib/lazyPage.tsx); resolves at once for an eager element. */
export function routePreload(route: SiteRoute): Promise<unknown> {
  const pre = (route.element.type as { preload?: () => Promise<unknown> }).preload;
  return pre ? pre() : Promise.resolve();
}

/** Paths with a concept-notes slot (mirror of CONTEXT_PATH in lib/klib/context.ts, kept here so other pages never import it). */
const KLIB_CONTEXT_PATH = /^\/(questions|practice\/python|visual|visual-notes)\/|^\/data-engineering\/?$/;

/** Load a page's data; a loader returning null means "not found". */
export async function loadPage(pathname: string): Promise<{ data: PageData; notFound: boolean }> {
  const { route, params } = matchRoute(pathname);
  // Each failure is noted, because Promise.all passes on only the first: chunkRecovery must know that both belong to this route.
  const note = (err: unknown): never => { noteRouteFailure(err, pathname); throw err; };
  const [data] = await Promise.all([route.load(params).catch(note), routePreload(route).catch(note)]);
  // E guest edit (klib): contextual "Concept notes" links for pages that have a slot, resolved here so SSR and client navigation
  // carry the same few links in the page data. The resolver and its index load only by import(), only for those paths.
  if (data && route !== notFoundRoute && KLIB_CONTEXT_PATH.test(pathname)) {
    const related = await (await import("./lib/klib/context").catch(note)).relatedForPage(pathname, data).catch(() => undefined);
    if (related) data.klibRelated = related;
  }
  if (data && route !== notFoundRoute) return { data, notFound: false };
  return { data: (await notFoundRoute.load({})) as PageData, notFound: true };
}
