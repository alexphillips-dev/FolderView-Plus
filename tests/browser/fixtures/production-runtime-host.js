/* Synthetic native list callbacks. The shipped VM and Dashboard adapters observe the real AJAX completions. */
if (location.pathname === '/vm') {
    window.loadlist = () => window.jQuery.get('/plugins/dynamix.vm.manager/include/VMMachines.php', rows => {
        document.getElementById('kvm_list').innerHTML = rows;
    });
} else if (location.pathname === '/dashboard') {
    window.loadlist = () => window.jQuery.post('/webGui/include/DashboardApps.php', { docker: '1', vms: '1' }, text => {
        const [docker, vm] = text.split(String.fromCharCode(0));
        for (const [type, rows] of [['docker', docker], ['vm', vm]]) {
            const widget = window.jQuery('#' + type + '_view');
            widget.children('tr.updated').remove();
            widget.append(rows);
        }
    });
}
document.addEventListener('DOMContentLoaded', () => window.loadlist());
