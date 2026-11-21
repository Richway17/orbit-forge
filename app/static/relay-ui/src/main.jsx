import React from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import ProjectPage from './pages/ProjectPage';
import IssuePanel from './pages/IssuePanel';
import './theme.css';

async function boot() {
  let moduleType = '';
  try {
    const context = await view.getContext();
    moduleType = (context && context.moduleKey) || (context && context.extension && context.extension.type) || '';
  } catch {
    moduleType = '';
  }
  const isPanel = /issue-panel|issuePanel|jira:issuePanel/i.test(String(moduleType));
  const root = createRoot(document.getElementById('root'));
  root.render(isPanel ? <IssuePanel /> : <ProjectPage />);
}

boot();
