import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStudioStore } from './hooks/useStudioStore';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { CreateProjectModal, MdImportModal } from './components/Modals';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import {
  formatHotkeyLabel,
  matchesHotkey,
  normalizeEditorHotkeys,
} from './utils/hotkeyUtils';
import { WelcomeView } from './views/WelcomeView';
import { DashboardView } from './views/DashboardView';
import { ManuscriptView } from './views/ManuscriptView';
import { WorldView } from './views/WorldView';
import { RelationsView } from './views/RelationsView';
import { AiAnalysisView } from './views/AiAnalysisView';
import { SettingsView } from './views/SettingsView';
import { I18nProvider } from './i18n/I18nContext';
import { uk } from './i18n/uk';
import { en } from './i18n/en';

export default function App() {
  const store = useStudioStore();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [createProjectModalOpen, setCreateProjectModalOpen] = useState(false);
  const [mdImportModalOpen, setMdImportModalOpen] = useState(false);
  const [mdImportNewBook, setMdImportNewBook] = useState(false);

  // Stage 7A: Global Book Search state
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [allChaptersContent, setAllChaptersContent] = useState<
    Record<string, string>
  >({});
  const [loadingSearchChapters, setLoadingSearchChapters] = useState(false);
  const [pendingSearchJump, setPendingSearchJump] = useState<{
    chapterId: string;
    startOffset: number;
    endOffset: number;
    token: number;
  } | null>(null);
  const [relationsSearchHint, setRelationsSearchHint] = useState<string | null>(
    null
  );

  const hotkeys = useMemo(
    () => normalizeEditorHotkeys(store.settings.hotkeys),
    [store.settings.hotkeys]
  );
  const globalSearchHotkeyLabel = useMemo(
    () => formatHotkeyLabel(hotkeys.toggleGlobalSearch),
    [hotkeys.toggleGlobalSearch]
  );

  useEffect(() => {
    if (!globalSearchOpen || !store.activeProject) return;
    let cancelled = false;
    setLoadingSearchChapters(true);
    void store
      .loadAllChaptersContent()
      .then((map) => {
        if (!cancelled) {
          setAllChaptersContent(map);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSearchChapters(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    globalSearchOpen,
    store.activeProject,
    store.activeChapterId,
    store.chapterContent,
    store.chaptersMeta,
    store.loadAllChaptersContent,
  ]);

  useEffect(() => {
    if (!store.activeProject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesHotkey(e, hotkeys.toggleGlobalSearch)) {
        e.preventDefault();
        e.stopPropagation();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hotkeys.toggleGlobalSearch, store.activeProject]);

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
    if (store.activeScreen === 'world' && screen !== 'world') {
      void store.flushWorldEntity();
    }
    if (screen !== 'manuscript') {
      setFocusMode(false);
    }
    store.setActiveScreen(screen);
  };

  const currentLang = store.settings.language === 'en' ? 'en' : 'uk';
  const loadingDict = currentLang === 'en' ? en : uk;

  if (!store.initialized) {
    return (
      <I18nProvider language={currentLang}>
        <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)] text-sm">
          {loadingDict['app.loadingStorage']}
        </div>
      </I18nProvider>
    );
  }

  return (
    <I18nProvider language={currentLang}>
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
              worldEntitiesCount={store.worldEntities.length}
              worldRelationsCount={store.worldRelations.length}
              aiExportsCount={store.aiExports.length}
              pendingProposalsCount={
                store.aiProposals.filter((p) => p.status === 'PENDING').length
              }
              onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
              globalSearchHotkeyLabel={globalSearchHotkeyLabel}
            />
          )}

          {/* Active Screen */}
          {store.activeScreen === 'dashboard' && (
            <DashboardView
              project={store.activeProject}
              structure={store.structure}
              chaptersMeta={store.chaptersMeta}
              activityEvents={store.activityEvents}
              worldEntitiesCount={store.worldEntities.length}
              worldCategoriesCount={
                store.worldSchema.categories.filter((c) => !c.archived).length
              }
              worldRelationsCount={store.worldRelations.length}
              aiExportsCount={store.aiExports.length}
              pendingProposalsCount={
                store.aiProposals.filter((p) => p.status === 'PENDING').length
              }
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
              fragmentNotes={store.fragmentNotes}
              settings={store.settings}
              storageLabel={store.storageLabel}
              saveStatus={store.saveStatus}
              lastSavedAt={store.lastSavedAt}
              worldSchema={store.worldSchema}
              worldEntities={store.worldEntities}
              worldRelations={store.worldRelations}
              worldEntitiesCount={store.worldEntities.length}
              aiExportsCount={store.aiExports.length}
              pendingProposalsCount={
                store.aiProposals.filter((p) => p.status === 'PENDING').length
              }
              focusMode={focusMode}
              onSetFocusMode={setFocusMode}
              onSelectProject={(id) => void store.selectProject(id)}
              onCreateProject={() => setCreateProjectModalOpen(true)}
              onRestoreJson={triggerJsonImport}
              onNavigate={handleNavigate}
              onOpenEntityInWorld={(id) => void store.openEntityInWorld(id)}
              onCreateRelation={(payload) =>
                void store.createWorldRelation(payload)
              }
              onUpdateRelation={(id, payload) =>
                void store.updateWorldRelation(id, payload)
              }
              onToggleTheme={store.toggleTheme}
              onUpdateSettings={(partial) => void store.updateSettings(partial)}
              onNotify={(kind, msg) => store.pushToast(kind, msg)}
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
              onCreateFragmentNote={store.createFragmentNote}
              onUpdateFragmentNoteText={store.updateFragmentNoteText}
              onReanchorFragmentNote={store.reanchorFragmentNote}
              onDeleteFragmentNote={store.deleteFragmentNote}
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
              onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
              pendingSearchJump={pendingSearchJump}
              onConsumeSearchJump={() => setPendingSearchJump(null)}
              onLoadAllChaptersContent={store.loadAllChaptersContent}
            />
          )}

          {store.activeScreen === 'world' && (
            <WorldView
              worldSchema={store.worldSchema}
              worldEntities={store.worldEntities}
              worldRelations={store.worldRelations}
              chaptersMeta={store.chaptersMeta}
              changelog={store.changelog}
              activeEntityId={store.activeEntityId}
              saveStatus={store.saveStatus}
              theme={store.settings.theme}
              showTechnicalDetails={Boolean(store.settings.showTechnicalDetails)}
              onToggleTheme={store.toggleTheme}
              onNavigate={handleNavigate}
              onSelectEntity={(id) => void store.selectWorldEntity(id)}
              onCreateEntity={(opts) => void store.createWorldEntity(opts)}
              onUpdateEntity={store.updateWorldEntity}
              onFlushEntity={() => void store.flushWorldEntity()}
              onDeleteEntity={(id) => void store.deleteWorldEntity(id)}
              onUpdateSchema={(updater, msg) =>
                void store.updateWorldSchema(updater, msg)
              }
              onDeleteRegistryItem={(kind, itemId) =>
                void store.deleteRegistryItem(kind, itemId)
              }
              onCreateRelation={(payload) =>
                void store.createWorldRelation(payload)
              }
              onUpdateRelation={(id, payload) =>
                void store.updateWorldRelation(id, payload)
              }
              onDeleteRelation={(id) => void store.deleteWorldRelation(id)}
              onRollbackChangelog={store.rollbackChangelogEntry}
              onOpenChapter={(id) => void store.openChapterInEditor(id)}
              onImageError={(msg) => store.pushToast('error', msg)}
            />
          )}

          {store.activeScreen === 'relations' && (
            <RelationsView
              worldSchema={store.worldSchema}
              worldEntities={store.worldEntities}
              worldRelations={store.worldRelations}
              chaptersMeta={store.chaptersMeta}
              theme={store.settings.theme}
              onToggleTheme={store.toggleTheme}
              onNavigate={handleNavigate}
              onOpenEntityInWorld={(id) => void store.openEntityInWorld(id)}
              onOpenChapter={(id) => void store.openChapterInEditor(id)}
              onUpdateSchema={(updater, msg) =>
                void store.updateWorldSchema(updater, msg)
              }
              onCreateRelation={(payload) =>
                void store.createWorldRelation(payload)
              }
              onUpdateRelation={(id, payload) =>
                void store.updateWorldRelation(id, payload)
              }
              onDeleteRelation={(id) => void store.deleteWorldRelation(id)}
              initialSearchQuery={relationsSearchHint}
              onConsumeInitialSearchQuery={() => setRelationsSearchHint(null)}
            />
          )}

          {store.activeScreen === 'analysis' && (
            <AiAnalysisView
              project={store.activeProject}
              structure={store.structure}
              chaptersMeta={store.chaptersMeta}
              worldSchema={store.worldSchema}
              worldEntities={store.worldEntities}
              worldRelations={store.worldRelations}
              aiExports={store.aiExports}
              aiImports={store.aiImports}
              aiProposals={store.aiProposals}
              activeIssuedExport={store.activeIssuedExport}
              theme={store.settings.theme}
              showTechnicalDetails={Boolean(store.settings.showTechnicalDetails)}
              onToggleTheme={store.toggleTheme}
              onNavigate={handleNavigate}
              onCreateExport={store.createAiExportPackage}
              onUpdatePermissions={store.updateAiPermissions}
              onImportAiResponse={store.importAiResponseJson}
              onAcceptProposal={store.acceptAiProposal}
              onRejectProposal={store.rejectAiProposal}
              onPostponeProposal={store.postponeAiProposal}
              onRollbackSession={store.rollbackAiImportSession}
              onOpenChapter={(id) => void store.openChapterInEditor(id)}
              onOpenEntity={(id) => void store.openEntityInWorld(id)}
              onOpenMdImport={() => {
                setMdImportNewBook(false);
                setMdImportModalOpen(true);
              }}
              onNotify={(kind, msg) => store.pushToast(kind, msg)}
            />
          )}

          {store.activeScreen === 'settings' && (
            <SettingsView
              project={store.activeProject}
              projects={store.projects}
              settings={store.settings}
              storageMode={store.storageMode}
              storageLabel={store.storageLabel}
              folderName={store.folderName}
              changelog={store.changelog}
              worldSchema={store.worldSchema}
              worldEntities={store.worldEntities}
              structure={store.structure}
              chaptersMeta={store.chaptersMeta}
              onExportBook={store.exportBookManuscript}
              onRollbackChangelog={store.rollbackChangelogEntry}
              onUpdateSettings={(partial) => void store.updateSettings(partial)}
              onNotifyWarning={(msg) => store.pushToast('warning', msg)}
              onNotifyError={(msg) => store.pushToast('error', msg)}
              onConnectLocalFolder={() => void store.connectLocalFolder()}
              onSwitchToIndexedDb={() => void store.switchToIndexedDb()}
              onExportJson={() => void store.exportJsonBackup()}
              onImportJson={triggerJsonImport}
              onExportZip={() => void store.exportProjectZip()}
              onRestoreZipSnapshot={(snap) =>
                void store.restoreVerifiedProjectSnapshot(snap)
              }
              onSelectBackupFolder={() => void store.selectBackupFolder()}
              onClearBackupFolder={() => void store.clearBackupFolder()}
              onPickLinkedDocument={store.pickLinkedDocument}
              onBindFallbackLinkedDocumentFile={
                store.bindFallbackLinkedDocumentFile
              }
              onPreparePullFromLinkedDocument={
                store.preparePullFromLinkedDocument
              }
              onApplyPullFromLinkedDocument={(preview) =>
                void store.applyPullFromLinkedDocument(preview)
              }
              onPushToLinkedDocument={() => void store.pushToLinkedDocument()}
              onUnlinkProjectDocument={() => void store.unlinkProjectDocument()}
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

      {store.activeProject && (
        <GlobalSearchModal
          open={globalSearchOpen}
          onClose={() => setGlobalSearchOpen(false)}
          structure={store.structure}
          chaptersMeta={store.chaptersMeta}
          chaptersContent={allChaptersContent}
          loadingChapters={loadingSearchChapters}
          worldSchema={store.worldSchema}
          worldEntities={store.worldEntities}
          worldRelations={store.worldRelations}
          hotkeyLabel={globalSearchHotkeyLabel}
          onSelectManuscriptMatch={(chapterId, startOffset, endOffset) => {
            setFocusMode(false);
            setPendingSearchJump({
              chapterId,
              startOffset,
              endOffset,
              token: Date.now(),
            });
            void store.openChapterInEditor(chapterId);
          }}
          onSelectWorldEntity={(entityId) => {
            setFocusMode(false);
            void store.openEntityInWorld(entityId);
          }}
          onSelectRelation={(_relationId, queryHint) => {
            setFocusMode(false);
            setRelationsSearchHint(queryHint);
            handleNavigate('relations');
          }}
        />
      )}

      <ToastContainer toasts={store.toasts} onDismiss={store.dismissToast} />
    </I18nProvider>
  );
}
