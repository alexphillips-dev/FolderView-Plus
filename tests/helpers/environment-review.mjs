export const environmentPreview = summary => {
    const section = incoming => ({
        current: 1, incoming, added: incoming - 1, removed: 0, changed: 1, unchanged: 0,
        missing: null, changedPreferences: 1, currentRules: 1, incomingRules: 2, rulesChanged: true,
        defaultsChanged: false, orderChanged: false, startOrderChanged: false, detailCount: incoming,
        details: Array.from({ length: Math.min(incoming, 20) }, (_, index) => ({
            ordinal: index + 1, status: index ? 'added' : 'changed', before: index ? 0 : 1,
            after: 2, added: index ? 2 : 1, removed: 0, missing: null, fields: index ? [] : ['containers']
        }))
    });
    const docker = section(summary.docker.folderCount);
    docker.missing = 1;
    docker.details.forEach((row, index) => { row.missing = index ? 0 : 1; });
    return {
        digest: 'f'.repeat(64), summary,
        review: {
            docker, vm: section(summary.vm.folderCount),
            themeWorkspace: { current: 0, incoming: summary.themeWorkspace.managedThemeCount,
                changed: true, activeChanged: true, profilesChanged: false }
        }
    };
};
