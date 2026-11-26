import React, { useRef, useState } from 'react';
import { useStudioStore } from './hooks/useStudioStore';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { CreateProjectModal, MdImportModal } from './components/Modals';
import { WelcomeView } from './views/WelcomeView';
import { DashboardView } from './views/DashboardView';
import { ManuscriptView } from './views/ManuscriptView';
import { PlaceholderView } from './views/PlaceholderView';
import { SettingsView } from './views/SettingsView';

export default function App() {
  const store = useStudioStore();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [createProjectModalOpen, setCreateProjectModalOpen] = useState(false);
  const [mdImportModalOpen, setMdImportModalOpen] = useState(false);
  const [mdImportNewBook, setMdImportNewBook] = useState(false);

  const jsonFileInputRef = useRef<HTMLInputElement>(null);

  const triggerJsonImport = () => {
    if (jsonFileInputRef.current) {
      jsonFileInputRef.current.value = '';
      jsonFileInputRef.current.click();
    }
  };

  const handleJsonFilePicked = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await store.importJsonBackupFile(file);
  };

  const handleNavigate = (screen: typeof store.activeScreen) => {
    if (screen !== 'manuscript') {
      setFocusMode(false);
    }
    store.setActiveScreen(screen);
  };

  if (!store.initialized) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)] text-sm">
        Завантаження локального сховища…
      </div>
    );
  }

  return (
    <>
      <input
        ref={jsonFileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleJsonFilePicked}
        className="hidden"
      />

      {!store.activeProject ? (
        <WelcomeView
          theme={store.settings.theme}
          onToggleTheme={store.toggleTheme}
          onCreateProject={() => setCreateProjectModalOpen(true)}
          onImportMd={() => {
            setMdImportNewBook(true);
            setMdImportModalOpen(true);
          }}
          onOpenLocalFolder={() => void store.connectLocalFolder()}
          onRestoreJson={triggerJsonImport}
          storageLabel={store.storageLabel}
        />
      ) : (
        <div className="h-screen w-screen overflow-hidden flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          {/* Left Navigation Sidebar (docked on Dashboard & other tabs; Manuscript uses its own pop-out drawer) */}
          {store.activeScreen !== 'manuscript' && (
            <Sidebar
              activeScreen={store.activeScreen}
              onNavigate={handleNavigate}
              projects={store.projects}
              activeProject={store.activeProject}
              onSelectProject={(id) => void store.selectProject(id)}
              onCreateProject={() => setCreateProjectModalOpen(true)}
              onRestoreJson={triggerJsonImport}
              storageLabel={store.storageLabel}
              saveStatus={store.saveStatus}
              compactRail={false}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
            />
          )}

          {/* Active Screen */}
          {store.activeScreen === 'dashboard' && (
            <DashboardView
              project={store.activeProject}
              structure={store.structure}
              chaptersMeta={store.chaptersMeta}
              activityEvents={store.activityEvents}
              theme={store.settings.theme}
              onToggleTheme={store.toggleTheme}
              onNavigate={handleNavigate}
              onContinueChapter={(id) => void store.openChapterInEditor(id)}
              onCreateFirstChapter={() => void store.createChapter()}
              onOpenMdImport={() => {
                setMdImportNewBook(false);
                setMdImportModalOpen(true);
              }}
            />
          )}

          {store.activeScreen === 'manuscript' && (
            <ManuscriptView
              projects={store.projects}
              activeProject={store.activeProject}
              structure={store.structure}
              chaptersMeta={store.chaptersMeta}
              activeChapterId={store.activeChapterId}
              chapterContent={store.chapterContent}
              chapterNote={store.chapterNote}
              noteUpdatedAt={store.noteUpdatedAt}
              settings={store.settings}
              storageLabel={store.storageLabel}
              saveStatus={store.saveStatus}
              lastSavedAt={store.lastSavedAt}
              focusMode={focusMode}
              onSetFocusMode={setFocusMode}
              onSelectProject={(id) => void store.selectProject(id)}
              onCreateProject={() => setCreateProjectModalOpen(true)}
              onRestoreJson={triggerJsonImport}
              onNavigate={handleNavigate}
              onToggleTheme={store.toggleTheme}
              onSelectChapter={(id) => void store.selectChapter(id)}
              onChapterContentChange={store.handleChapterContentChange}
              onFlushChapterContent={() => void store.flushChapterContent()}
              onChapterTitleChange={(id, title) =>
                void store.renameChapter(id, title)
              }
              onChapterStatusChange={(id, status) =>
                void store.updateChapterStatus(id, status)
              }
              onChapterNoteChange={store.handleChapterNoteChange}
              onFlushChapterNote={() => void store.flushChapterNote()}
              onCreatePart={(title) => void store.createPart(title)}
              onRenamePart={(partId, title) =>
                void store.renamePart(partId, title)
              }
              onMovePart={(partId, dir) => void store.movePart(partId, dir)}
              onDeletePart={(partId) => void store.deletePart(partId)}
              onCreateChapter={(partId, title) =>
                void store.createChapter(partId, title)
              }
              onRenameChapter={(id, title) =>
                void store.renameChapter(id, title)
              }
              onMoveChapterOrder={(partId, chId, dir) =>
                void store.moveChapterOrder(partId, chId, dir)
              }
              onMoveChapterToPart={(chId, targetPartId) =>
                void store.moveChapterToPart(chId, targetPartId)
              }
              onDeleteChapter={(id) => void store.deleteChapter(id)}
            />
          )}

          {(store.activeScreen === 'world' ||
            store.activeScreen === 'relations' ||
            store.activeScreen === 'analysis') && (
            <PlaceholderView
              screen={store.activeScreen}
              onNavigate={handleNavigate}
              onOpenMdImport={
                store.activeScreen === 'analysis'
                  ? () => {
                      setMdImportNewBook(false);
                      setMdImportModalOpen(true);
                    }
                  : undefined
              }
            />
          )}

          {store.activeScreen === 'settings' && (
            <SettingsView
              project={store.activeProject}
              settings={store.settings}
              storageMode={store.storageMode}
              storageLabel={store.storageLabel}
              folderName={store.folderName}
              onUpdateSettings={(partial) => void store.updateSettings(partial)}
              onConnectLocalFolder={() => void store.connectLocalFolder()}
              onSwitchToIndexedDb={() => void store.switchToIndexedDb()}
              onExportJson={() => void store.exportJsonBackup()}
              onImportJson={triggerJsonImport}
              onUpdateProjectMeta={(data) => void store.updateProjectMeta(data)}
              onDeleteProject={(id) => void store.deleteProject(id)}
            />
          )}
        </div>
      )}

      {/* Global Modals */}
      <CreateProjectModal
        open={createProjectModalOpen}
        onClose={() => setCreateProjectModalOpen(false)}
        onCreate={(data) => {
          setCreateProjectModalOpen(false);
          void store.createProject(data);
        }}
      />

      <MdImportModal
        open={mdImportModalOpen}
        parts={store.structure.parts}
        createNewBookMode={mdImportNewBook}
        onClose={() => setMdImportModalOpen(false)}
        onImport={(payload) => {
          setMdImportModalOpen(false);
          void store.importMarkdownChapters(payload);
        }}
      />

      <ToastContainer toasts={store.toasts} onDismiss={store.dismissToast} />
    </>
  );
}
