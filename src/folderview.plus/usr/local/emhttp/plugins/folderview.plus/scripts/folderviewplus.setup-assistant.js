/* Setup assistant presets and quick-profile helpers extracted from folderviewplus.js. */
const WIZARD_DONE_STORAGE_KEY = 'fv.settings.wizard.v1.done';
const SETUP_ASSISTANT_DONE_STORAGE_KEY = 'fv.settings.setupAssistant.v2.done';
const SETUP_ASSISTANT_DRAFT_STORAGE_KEY = 'fv.settings.setupAssistant.v2.draft';
const SETUP_ASSISTANT_PRESETS_STORAGE_KEY = 'fv.settings.setupAssistant.v2.presets';
const SETUP_ASSISTANT_DRAFT_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 14;
const SETUP_ASSISTANT_PRESETS_MAX = 20;
const SETUP_ASSISTANT_VERSION = 2;

// Shared by normal Settings imports, VM summaries and the optional wizard.
const formatBytesShort = (bytes) => {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value <= 0) {
        return '';
    }
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = value;
    let index = 0;
    while (size >= 1024 && index < units.length - 1) {
        size /= 1024;
        index += 1;
    }
    const rounded = size >= 100 || index === 0 ? Math.round(size) : Number(size.toFixed(1));
    return `${globalThis.FolderViewPlusI18n?.formatNumber?.(rounded, { maximumFractionDigits: 1 }) || rounded} ${units[index]}`;
};

const resolveImportTrustInfo = (parsed) => {
    const trustValue = parsed && typeof parsed === 'object' && parsed.trust && typeof parsed.trust === 'object'
        ? parsed.trust
        : {};
    const rawLevel = String(trustValue.level || '').trim().toLowerCase();
    let level = 'trusted';
    if (rawLevel === 'legacy' || rawLevel === 'untrusted') {
        level = rawLevel;
    } else if (parsed?.legacy === true) {
        level = 'legacy';
    }

    const defaultLabels = {
        trusted: 'Validated schema',
        legacy: 'Legacy compatibility',
        untrusted: 'Validation warning'
    };
    const label = String(trustValue.label || '').trim() || defaultLabels[level];
    const reason = String(trustValue.reason || '').trim();
    return {
        level,
        label,
        reason
    };
};

const SETUP_ASSISTANT_STEPS = ['welcome', 'profile', 'import', 'rules', 'behavior', 'review'];
const SETUP_ASSISTANT_STEPS_BY_ROUTE = {
    new: ['welcome', 'profile', 'templates', 'rules', 'behavior', 'review'],
    migrate: [...SETUP_ASSISTANT_STEPS],
    advanced: [...SETUP_ASSISTANT_STEPS]
};
const SETUP_ASSISTANT_EXPERIENCE_MODES = new Set(['guided', 'expert']);
const SETUP_ASSISTANT_APPLY_SAFETY_MODES = new Set(['auto', 'strict', 'fast']);
const SETUP_ASSISTANT_ENV_PRESETS = {
    home_lab: {
        label: 'Home Lab',
        description: 'Balanced defaults for personal or mixed-use servers.',
        behavior: {
            docker: {
                sortMode: 'created',
                hideEmptyFolders: false,
                statusMode: 'summary',
                statusWarnStoppedPercent: 60,
                healthCardsEnabled: true,
                runtimeBadgeEnabled: false
            },
            vm: {
                sortMode: 'created',
                hideEmptyFolders: false,
                statusMode: 'summary',
                statusWarnStoppedPercent: 60,
                healthCardsEnabled: true,
                runtimeBadgeEnabled: false
            }
        }
    },
    production: {
        label: 'Production',
        description: 'Stricter visibility with stronger attention thresholds.',
        behavior: {
            docker: {
                sortMode: 'manual',
                hideEmptyFolders: true,
                statusMode: 'summary',
                statusWarnStoppedPercent: 40,
                healthCardsEnabled: true,
                runtimeBadgeEnabled: true
            },
            vm: {
                sortMode: 'manual',
                hideEmptyFolders: true,
                statusMode: 'summary',
                statusWarnStoppedPercent: 40,
                healthCardsEnabled: true,
                runtimeBadgeEnabled: true
            }
        }
    },
    media_stack: {
        label: 'Media Stack',
        description: 'Relaxed defaults tuned for larger media container sets.',
        behavior: {
            docker: {
                sortMode: 'alpha',
                hideEmptyFolders: false,
                statusMode: 'summary',
                statusWarnStoppedPercent: 70,
                healthCardsEnabled: true,
                runtimeBadgeEnabled: false
            },
            vm: {
                sortMode: 'alpha',
                hideEmptyFolders: false,
                statusMode: 'summary',
                statusWarnStoppedPercent: 70,
                healthCardsEnabled: true,
                runtimeBadgeEnabled: false
            }
        }
    }
};
const SETUP_ASSISTANT_PROFILE_PRESETS = {
    safe: {
        label: 'Safe',
        description: 'Best stability defaults with low background activity.',
        runtime: {
            liveRefreshEnabled: false,
            liveRefreshSeconds: 20,
            performanceProfile: 'standard',
            performanceMode: false,
            lazyPreviewEnabled: false,
            lazyPreviewThreshold: 30
        },
        health: {
            cardsEnabled: true,
            runtimeBadgeEnabled: false
        },
        status: {
            mode: 'summary',
            trendEnabled: true,
            attentionAccent: true
        }
    },
    balanced: {
        label: 'Balanced',
        description: 'Recommended defaults for daily use.',
        runtime: {
            liveRefreshEnabled: false,
            liveRefreshSeconds: 20,
            performanceProfile: 'adaptive',
            performanceMode: true,
            lazyPreviewEnabled: false,
            lazyPreviewThreshold: 30
        },
        health: {
            cardsEnabled: true,
            runtimeBadgeEnabled: false
        },
        status: {
            mode: 'summary',
            trendEnabled: true,
            attentionAccent: true
        }
    },
    power: {
        label: 'Power',
        description: 'Adaptive refresh, deferred previews, and richer telemetry for large installs.',
        runtime: {
            liveRefreshEnabled: true,
            liveRefreshSeconds: 20,
            performanceProfile: 'adaptive',
            performanceMode: true,
            lazyPreviewEnabled: true,
            lazyPreviewThreshold: 45
        },
        health: {
            cardsEnabled: true,
            runtimeBadgeEnabled: true
        },
        status: {
            mode: 'summary',
            trendEnabled: true,
            attentionAccent: true
        }
    }
};
const QUICK_PROFILE_PRESETS = {
    balanced: {
        label: 'Balanced',
        description: 'Recommended defaults for daily use.',
        profile: 'balanced',
        environment: 'home_lab'
    },
    minimal: {
        label: 'Minimal',
        description: 'Lower-noise layout with fewer visual badges and cards.',
        profile: 'safe',
        environment: 'home_lab',
        overridesByType: {
            docker: {
                hideEmptyFolders: true,
                health: {
                    cardsEnabled: false,
                    runtimeBadgeEnabled: false
                },
                badges: {
                    running: true,
                    stopped: false,
                    updates: true
                }
            },
            vm: {
                hideEmptyFolders: true,
                health: {
                    cardsEnabled: false,
                    runtimeBadgeEnabled: false
                },
                badges: {
                    running: true,
                    stopped: false
                }
            }
        }
    },
    power: {
        label: 'Power',
        description: 'Higher visibility and faster telemetry refresh for large installs.',
        profile: 'power',
        environment: 'production'
    },
    media_stack: {
        label: 'Media Stack',
        description: 'Balanced runtime defaults with media-focused sort and thresholds.',
        profile: 'balanced',
        environment: 'media_stack'
    }
};

const normalizeQuickProfilePresetId = (value, fallback = 'balanced') => {
    const presetId = String(value || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(QUICK_PROFILE_PRESETS, presetId)) {
        return presetId;
    }
    const fallbackId = String(fallback || '').trim().toLowerCase();
    if (!fallbackId) {
        return '';
    }
    return Object.prototype.hasOwnProperty.call(QUICK_PROFILE_PRESETS, fallbackId)
        ? fallbackId
        : 'balanced';
};

const validateSetupAssistantImportPlans = (importPlans = {}) => {
    const blockers = [];
    const warnings = [];
    const includeTypes = [];
    for (const type of ['docker', 'vm']) {
        const plan = importPlans && typeof importPlans === 'object' ? importPlans[type] : null;
        if (!plan || plan.include !== true) continue;
        includeTypes.push(type);
        if (!plan.parsed) {
            blockers.push(`${type.toUpperCase()} import is enabled but no file is selected.`);
        }
        if (plan.parsed?.legacy === true) {
            warnings.push(`${type.toUpperCase()} import uses legacy format. Review diff before apply.`);
        }
        const planWarnings = Array.isArray(plan.warnings) ? plan.warnings : [];
        warnings.push(...planWarnings.map((message) => `${type.toUpperCase()}: ${message}`));
    }
    return { blockers, warnings, includeTypes };
};

const createSetupAssistantApplySession = async (globalRollbackApi, conflictError) => {
    const checkpoint = await globalRollbackApi('rollback_checkpoint', { reason: 'setup_assistant_apply' });
    const name = checkpoint?.name;
    const requireFence = (value) => {
        if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) throw conflictError();
        return value;
    };
    if (!name) throw conflictError();
    let fence = requireFence(checkpoint?.setupFence);
    let changed = false, needsDockerSync = false;
    return {
        name,
        fields: () => ({ setupCheckpoint: name, setupFence: fence }),
        acknowledge: (response) => {
            const nextFence = requireFence(response?.setupFence);
            changed ||= nextFence !== fence;
            needsDockerSync ||= response.setupNeedsDockerSync === true;
            fence = nextFence;
        },
        hasChanges: () => changed,
        needsDockerSync: () => needsDockerSync,
        restore: () => globalRollbackApi('rollback_restore_setup', { name, setupFence: fence })
    };
};

const syncSetupAssistantDockerOrder = async (apiPostJson, setupApply) => {
    const result = await apiPostJson('/plugins/folderview.plus/server/sync_order.php', { type: 'docker', ...setupApply?.fields() });
    if (result?.syncOutcome === 'queued') {
        throw new Error(setupAssistantT('common.server.folderview-plus-configuration-is-busy-please-retry-the-action-260891', 'FolderView Plus configuration is busy. Please retry the action.'));
    }
    if (!result?.ok || !['synced', 'unmanaged'].includes(result.syncOutcome)) {
        throw new Error(result?.error || setupAssistantT('common.repair.docker-start-order-sync-failed-5c0ab5', 'Docker start order sync failed'));
    }
    setupApply?.acknowledge(result);
    return result.syncOutcome;
};

const emptySetupAssistantTemplateOutcome = () => ({
    selected: 0, created: 0, skippedExisting: 0,
    assignment: {
        enabled: false, totalItems: 0, matched: 0, unmatched: 0,
        reviewNeededCount: 0, reviewItems: [], itemDetails: [], updatedFolders: 0
    }
});

Object.assign(window, {
    WIZARD_DONE_STORAGE_KEY,
    SETUP_ASSISTANT_DONE_STORAGE_KEY,
    SETUP_ASSISTANT_DRAFT_STORAGE_KEY,
    SETUP_ASSISTANT_PRESETS_STORAGE_KEY,
    SETUP_ASSISTANT_DRAFT_MAX_AGE_MS,
    SETUP_ASSISTANT_PRESETS_MAX,
    SETUP_ASSISTANT_VERSION,
    SETUP_ASSISTANT_STEPS,
    SETUP_ASSISTANT_STEPS_BY_ROUTE,
    SETUP_ASSISTANT_EXPERIENCE_MODES,
    SETUP_ASSISTANT_APPLY_SAFETY_MODES,
    SETUP_ASSISTANT_ENV_PRESETS,
    SETUP_ASSISTANT_PROFILE_PRESETS,
    QUICK_PROFILE_PRESETS,
    normalizeQuickProfilePresetId,
    validateSetupAssistantImportPlans
});

window.FolderViewPlusSetupAssistantSupport = Object.freeze({
    WIZARD_DONE_STORAGE_KEY,
    SETUP_ASSISTANT_DONE_STORAGE_KEY,
    SETUP_ASSISTANT_DRAFT_STORAGE_KEY,
    SETUP_ASSISTANT_PRESETS_STORAGE_KEY,
    SETUP_ASSISTANT_DRAFT_MAX_AGE_MS,
    SETUP_ASSISTANT_PRESETS_MAX,
    SETUP_ASSISTANT_VERSION,
    SETUP_ASSISTANT_STEPS,
    SETUP_ASSISTANT_STEPS_BY_ROUTE,
    SETUP_ASSISTANT_EXPERIENCE_MODES,
    SETUP_ASSISTANT_APPLY_SAFETY_MODES,
    SETUP_ASSISTANT_ENV_PRESETS,
    SETUP_ASSISTANT_PROFILE_PRESETS,
    QUICK_PROFILE_PRESETS,
    normalizeQuickProfilePresetId,
    validateSetupAssistantImportPlans
});
window.FolderViewPlusSetupAssistantSupportModuleLoaded = true;
