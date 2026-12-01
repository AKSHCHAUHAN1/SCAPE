import { describe, it, expect } from 'vitest';
import { getTemplateMeta, inferTemplateType } from './templateMeta.js';

describe('templateMeta helpers', () => {
  it('returns distinct defaults and pipeline summaries per tech template', () => {
    const nodeMeta = getTemplateMeta('nodejs-api');
    const pythonMeta = getTemplateMeta('python-api');
    const containerMeta = getTemplateMeta('container-api');
    const staticMeta = getTemplateMeta('static-frontend');

    expect(nodeMeta.isApi).toBe(true);
    expect(nodeMeta.defaultIncludeDatabase).toBe(true);
    expect(nodeMeta.pipelineSummary).toContain('npm test');

    expect(pythonMeta.isApi).toBe(true);
    expect(pythonMeta.defaultIncludeDatabase).toBe(true);
    expect(pythonMeta.pipelineSummary).toContain('pytest');

    expect(containerMeta.isApi).toBe(true);
    expect(containerMeta.defaultIncludeDatabase).toBe(false);
    expect(containerMeta.pipelineSummary).toContain('docker build');

    expect(staticMeta.isApi).toBe(false);
    expect(staticMeta.defaultOutputDirectory).toBe('dist');
    expect(staticMeta.pipelineSummary).toContain('CloudFront');
  });

  it('infers template type from template name when templateType is absent', () => {
    expect(inferTemplateType(null, 'Python FastAPI')).toBe('python-api');
    expect(inferTemplateType(null, 'Containerized API')).toBe('container-api');
    expect(inferTemplateType(null, 'Static Frontend')).toBe('static-frontend');
    expect(inferTemplateType(null, 'Node.js API')).toBe('nodejs-api');
  });
});
