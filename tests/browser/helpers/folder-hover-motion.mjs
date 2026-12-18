import assert from 'node:assert/strict';

export const animations = ['lift', 'bounce', 'pop', 'glow', 'flip', 'wiggle', 'slide', 'swing', 'jelly', 'orbit', 'heartbeat', 'nod'];

// Seek to a visible frame so slow test machines can verify actual movement.
export const assertMotion = async (target, effect) => {
    const result = await target.evaluate((node, effect) => {
        const animation = node.getAnimations().find(item => item.animationName === 'fv-folder-hover-' + effect);
        if (!animation) return 'missing';
        if (node.matches('.folder-outer')) {
            const cell = node.closest('td.folder-name');
            if ([cell, node.parentElement].some(el => getComputedStyle(el).overflow !== 'visible')) return 'cropped';
            if (getComputedStyle(node).overflow !== 'hidden') return 'lost text clipping';
        }
        const bounds = () => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return [x, y, width, height];
        };
        animation.pause();
        animation.currentTime = 0;
        const from = bounds();
        const { duration, iterations } = animation.effect.getTiming();
        const displaced = () => bounds().some((value, index) => Math.abs(value - from[index]) > 0.1);
        animation.currentTime = duration * (effect === 'flip' ? 0.24 : 0.32);
        if (!displaced()) return 'stationary';
        animation.currentTime = duration;
        return iterations === 1 && !displaced() ? 'moved' : 'did not settle after one cycle';
    }, effect);
    assert.equal(result, 'moved', effect + ' should visibly animate the folder');
};
