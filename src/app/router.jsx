import { createBrowserRouter } from "react-router-dom";

import ClientsPage from "../features/clients/ClientsPage";
import LiveSessionParticipantPage from "../features/live-sessions/LiveSessionParticipantPage";
import DashboardPage from "../features/dashboard/DashboardPage";
import GamesPage from "../features/games/GamesPage";
import ActivitiesPage from "../features/activities/ActivitiesPage";
import ActivityDetailPage from "../features/activities/ActivityDetailPage";
import { MadLibLibrary, MadLibPlayPage } from "../features/mad-libs/MadLibsPage";
import MadLibBuilderPage from "../features/mad-libs/MadLibBuilderPage";
import ISpyLibraryPage from "../features/ispy/ISpyLibraryPage";
import ISpyPage from "../features/ispy/ISpyPage";
import GamePage from "../features/games/GamePage";
import TriviaEditorPage from "../features/games/TriviaEditorPage";
import BingoEditorPage from "../features/games/BingoEditorPage";
import PromptSpinnerPage from "../features/games/PromptSpinnerPage";
import VisualGamesPage from "../features/games/VisualGamesPage";
import VisualGameCanvasPage from "../features/games/VisualGameCanvasPage";
import SpotItPage from "../features/games/SpotItPage";
import MemoryGamePage from "../features/games/MemoryGamePage";
import InterventionsPage from "../features/interventions/InterventionsPage";
import InterventionDetailPage from "../features/interventions/InterventionDetailPage";
import InterventionEditorPage from "../features/interventions/InterventionEditorPage";
import NotFoundPage from "../features/not-found/NotFoundPage";
import PromptDeckPage from "../features/prompts/PromptDeckPage";
import PromptsPage from "../features/prompts/PromptsPage";
import SavedPage from "../features/saved/SavedPage";
import ResourceLibraryPage from "../features/resources/ResourceLibraryPage";
import SceneBuilderPage from "../features/scene-builder/SceneBuilderPage";
import SettingsPage from "../features/settings/SettingsPage";
import WhiteboardPage from "../features/whiteboard/WhiteboardPage";
import WorkbooksPage from "../features/workbooks/WorkbooksPage";
import WorksheetsPage from "../features/worksheets/WorksheetsPage";
import WorksheetBuilderPage from "../features/worksheets/WorksheetBuilderPage";
import WorksheetDetailPage from "../features/worksheets/WorksheetDetailPage";
import WorksheetPreviewPage from "../features/worksheets/WorksheetPreviewPage";
import WorksheetSessionPage from "../features/worksheets/WorksheetSessionPage";
import AppLayout from "../layouts/AppLayout";
import { ErrorFallback } from "../shared/components/ErrorBoundary";

function workspaceLabRoute() {
  return {
    path: "workspace-lab",
    lazy: async () => {
      const { default: Component } =
        await import("../features/collaborative-workspace/CollaborativeWorkspacePrototype");
      return { Component };
    },
  };
}

export function createAppRoutes({ enableWorkspaceLab = import.meta.env.DEV } = {}) {
  return [
    {
      path: "/join/:sessionId",
      element: <LiveSessionParticipantPage />,
      errorElement: <ErrorFallback />,
    },
    {
      path: "/",
      element: <AppLayout />,
      errorElement: <ErrorFallback />,
      children: [
        {
          index: true,
          element: <DashboardPage />,
        },
        {
          path: "prompts",
          element: <PromptsPage />,
        },
        {
          path: "prompts/:deckId",
          element: <PromptDeckPage />,
        },
        {
          path: "interventions",
          element: <InterventionsPage />,
        },
        {
          path: "interventions/:interventionId/edit",
          element: <InterventionEditorPage />,
        },
        {
          path: "interventions/:interventionId",
          element: <InterventionDetailPage />,
        },
        {
          path: "games",
          element: <GamesPage />,
        },
        { path: "activities", element: <ActivitiesPage /> },
        { path: "activities/mad-libs", element: <MadLibLibrary /> },
        { path: "activities/mad-libs/new", element: <MadLibBuilderPage /> },
        { path: "activities/mad-libs/:templateId/edit", element: <MadLibBuilderPage /> },
        { path: "activities/i-spy", element: <ISpyLibraryPage /> },
        { path: "activities/i-spy/:boardId", element: <ISpyPage /> },
        { path: "activities/mad-libs/:templateId", element: <MadLibPlayPage /> },
        { path: "activities/:activityId", element: <ActivityDetailPage /> },
        {
          path: "games/prompt-spinner",
          element: <PromptSpinnerPage />,
        },
        {
          path: "games/visual",
          element: <VisualGamesPage />,
        },
        {
          path: "games/visual/:imageId",
          element: <VisualGameCanvasPage />,
        },
        { path: "games/spot-it", element: <SpotItPage /> },
        { path: "games/memory", element: <MemoryGamePage /> },
        {
          path: "games/:gameId",
          element: <GamePage />,
        },
        {
          path: "games/:gameId/bingo-edit",
          element: <BingoEditorPage />,
        },
        {
          path: "games/:gameId/edit",
          element: <TriviaEditorPage />,
        },
        {
          path: "worksheets",
          element: <WorksheetsPage />,
        },
        {
          path: "worksheets/:worksheetId",
          element: <WorksheetDetailPage />,
        },
        {
          path: "worksheets/:worksheetId/build",
          element: <WorksheetBuilderPage />,
        },
        {
          path: "worksheets/:worksheetId/preview",
          element: <WorksheetPreviewPage />,
        },
        {
          path: "worksheets/:worksheetId/session",
          element: <WorksheetSessionPage />,
        },
        {
          path: "workbooks",
          element: <WorkbooksPage />,
        },
        {
          path: "whiteboard",
          element: <WhiteboardPage />,
        },
        {
          path: "scene-builder",
          element: <SceneBuilderPage />,
        },
        ...(enableWorkspaceLab ? [workspaceLabRoute()] : []),
        {
          path: "clients",
          element: <ClientsPage />,
        },
        {
          path: "saved",
          element: <SavedPage />,
        },
        { path: "resources", element: <ResourceLibraryPage /> },
        {
          path: "settings",
          element: <SettingsPage />,
        },
        {
          path: "*",
          element: <NotFoundPage />,
        },
      ],
    },
  ];
}

export const appRoutes = createAppRoutes();

export const router = createBrowserRouter(appRoutes);
