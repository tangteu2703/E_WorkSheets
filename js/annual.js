/**
 * AnnualModule - Tổng hợp Công theo Năm
 */
const AnnualModule = (() => {
    let currentYear = new Date().getFullYear();
    let chart = null;
    let lastData = { workers: [], matrix: {} }; // Dữ liệu bảng hiện tại — dùng cho xuất file
    const MONTHS = ['Th.1', 'Th.2', 'Th.3', 'Th.4', 'Th.5', 'Th.6', 'Th.7', 'Th.8', 'Th.9', 'Th.10', 'Th.11', 'Th.12'];

    const $ = id => document.getElementById(id);

    function init() {
        $('ann-year').value = currentYear;
        $('ann-year').addEventListener('change', e => {
            currentYear = parseInt(e.target.value);
            render();
        });
        setupExport();
        render();
    }

    /* ============================================================
       XUẤT BẢNG CÔNG (Excel / PDF)
       ============================================================ */
    function setupExport() {
        document.querySelectorAll('[data-ann-export]').forEach(item => {
            item.addEventListener('click', e => {
                e.preventDefault();
                const type = item.dataset.annExport;
                if (type === 'excel') exportExcel();
                else if (type === 'pdf') exportPdf();
            });
        });
    }

    /** Chuẩn bị dữ liệu xuất: mỗi dòng 1 công nhân + dòng tổng toàn đội */
    function buildExportRows() {
        const { workers, matrix } = lastData;
        const monthTotals = Array(12).fill(0);
        let grand = 0;
        const rows = workers.map((w, i) => {
            const months = [];
            let total = 0;
            for (let m = 1; m <= 12; m++) {
                const v = (matrix[w.id] && matrix[w.id][m]) || 0;
                months.push(v);
                monthTotals[m - 1] += v;
                total += v;
            }
            grand += total;
            return { stt: i + 1, id: w.id, name: w.hoTen, months, total };
        });
        return { rows, monthTotals, grand };
    }

    function setExportBusy(busy, label) {
        const btn = $('ann-btn-export');
        if (!btn) return;
        btn.disabled = busy;
        btn.innerHTML = busy
            ? `<span class="spinner-border spinner-border-sm"></span><span class="d-none d-sm-inline">${label}</span>`
            : `<i class="bi bi-download"></i><span class="d-none d-sm-inline">Xuất bảng công</span>`;
    }

    /* ---- Excel ---- */
    function exportExcel() {
        if (typeof XLSX === 'undefined') {
            showToast('Thư viện Excel chưa tải xong, vui lòng thử lại!', 'error');
            return;
        }
        if (!lastData.workers.length) {
            showToast('Không có dữ liệu để xuất!', 'error');
            return;
        }

        const { rows, monthTotals, grand } = buildExportRows();
        const cell = v => (v > 0 ? fmt(v) : '');

        const aoa = [];
        aoa.push([`BẢNG TỔNG HỢP CÔNG NĂM ${currentYear}`]);
        aoa.push([`Ngày xuất: ${new Date().toLocaleString('vi-VN')}`]);
        aoa.push([]);
        aoa.push(['STT', 'Mã NV', 'Họ và tên', ...MONTHS, 'Tổng']);
        rows.forEach(r => {
            aoa.push([r.stt, r.id, r.name, ...r.months.map(cell), fmt(r.total)]);
        });
        aoa.push(['', '', 'TỔNG TOÀN ĐỘI', ...monthTotals.map(cell), fmt(grand)]);

        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = [{ wch: 5 }, { wch: 10 }, { wch: 26 }, ...MONTHS.map(() => ({ wch: 7 })), { wch: 9 }];
        const lastCol = MONTHS.length + 3;
        ws['!merges'] = [
            { s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } },
            { s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } },
        ];
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: 3 + rows.length, c: lastCol } }) };

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, `Nam ${currentYear}`);
        XLSX.writeFile(wb, `Tong_Hop_Cong_Nam_${currentYear}.xlsx`);
        showToast(`Đã xuất file Excel bảng công năm ${currentYear}!`, 'success');
    }

    /* ---- PDF (giữ nguyên tiếng Việt có dấu nhờ html2pdf) ---- */
    function exportPdf() {
        if (typeof html2pdf === 'undefined') {
            showToast('Thư viện PDF chưa tải xong, vui lòng thử lại!', 'error');
            return;
        }
        if (!lastData.workers.length) {
            showToast('Không có dữ liệu để xuất!', 'error');
            return;
        }

        const { rows, monthTotals, grand } = buildExportRows();
        const CELL_COLORS = {
            'yc-high': 'background:#d1fae5;color:#065f46;',
            'yc-mid': 'background:#fef3c7;color:#92400e;',
            'yc-low': 'background:#fee2e2;color:#991b1b;',
            'yc-zero': 'color:#cbd5e1;',
        };
        const td = 'border:1px solid #cbd5e1;padding:5px 4px;text-align:center;';
        const th = td + 'background:#1e3a8a;color:#fff;font-weight:700;';

        const bodyHtml = rows.map((r, idx) => {
            const zebra = idx % 2 ? 'background:#f8fafc;' : '';
            const cells = r.months.map((v, mi) =>
                `<td style="${td}${CELL_COLORS[monthCellClass(v, currentYear, mi + 1)]}">${v > 0 ? fmt(v) : ''}</td>`
            ).join('');
            return `<tr style="${zebra}">
                <td style="${td}color:#64748b;">${r.stt}</td>
                <td style="${td}color:#2563eb;font-weight:600;">${escapeHtml(r.id)}</td>
                <td style="${td}text-align:left;font-weight:600;">${escapeHtml(r.name)}</td>
                ${cells}
                <td style="${td}background:#e0f2fe;color:#075985;font-weight:700;">${fmt(r.total)}</td>
            </tr>`;
        }).join('');

        const footHtml = `<tr style="background:#f1f5f9;font-weight:700;">
            <td style="${td}text-align:right;" colspan="3">TỔNG TOÀN ĐỘI</td>
            ${monthTotals.map(v => `<td style="${td}">${v > 0 ? fmt(v) : ''}</td>`).join('')}
            <td style="${td}background:#1e3a8a;color:#fff;">${fmt(grand)}</td>
        </tr>`;

        const html = `
        <div style="width:1060px;padding:6px 4px;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
            <div style="text-align:center;margin-bottom:4px;font-size:20px;font-weight:800;color:#1e3a8a;">
                BẢNG TỔNG HỢP CÔNG NĂM ${currentYear}
            </div>
            <div style="text-align:center;margin-bottom:12px;font-size:11px;color:#64748b;">
                Số công nhân: <b>${rows.length}</b> &nbsp;•&nbsp; Tổng công: <b>${fmt(grand)}</b> &nbsp;•&nbsp; Ngày xuất: ${new Date().toLocaleString('vi-VN')}
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:11px;">
                <thead><tr>
                    <th style="${th}width:32px;">#</th>
                    <th style="${th}width:62px;">Mã NV</th>
                    <th style="${th}text-align:left;">Họ và tên</th>
                    ${MONTHS.map(m => `<th style="${th}width:50px;">${m}</th>`).join('')}
                    <th style="${th}width:58px;background:#0369a1;">Tổng</th>
                </tr></thead>
                <tbody>${bodyHtml}${footHtml}</tbody>
            </table>
            <div style="margin-top:10px;font-size:10px;color:#475569;display:flex;gap:14px;">
                <span><span style="display:inline-block;width:10px;height:10px;${CELL_COLORS['yc-high']}border:1px solid #a7f3d0;"></span> ≥ 90% công</span>
                <span><span style="display:inline-block;width:10px;height:10px;${CELL_COLORS['yc-mid']}border:1px solid #fde68a;"></span> 60 – 89%</span>
                <span><span style="display:inline-block;width:10px;height:10px;${CELL_COLORS['yc-low']}border:1px solid #fecaca;"></span> 1 – 59%</span>
            </div>
        </div>`;

        setExportBusy(true, 'Đang tạo PDF...');
        html2pdf()
            .set({
                margin: [8, 8, 8, 8],
                filename: `Tong_Hop_Cong_Nam_${currentYear}.pdf`,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
                pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' },
            })
            .from(html)
            .save()
            .then(() => {
                setExportBusy(false);
                showToast(`Đã xuất file PDF bảng công năm ${currentYear}!`, 'success');
            })
            .catch(err => {
                console.error(err);
                setExportBusy(false);
                showToast('Xuất PDF thất bại!', 'error');
            });
    }

    function escapeHtml(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function render() {
        const workers = StorageManager.getWorkers().filter(w => w.trangThai === 'active');
        lastData = { workers, matrix: {} };
        if (!workers.length) {
            $('ann-tbody').innerHTML = `<tr><td colspan="15" class="text-center text-muted py-4">Không có công nhân nào</td></tr>`;
            return;
        }

        // Build data matrix: workerData[wId][month] = total
        const matrix = {};
        workers.forEach(w => { matrix[w.id] = {}; });

        for (let m = 1; m <= 12; m++) {
            const md = StorageManager.getMonthAttendance(currentYear, m);
            workers.forEach(w => {
                const wd = md[w.id] || {};
                let t = 0;
                Object.values(wd).forEach(v => { t += parseFloat(v) || 0; });
                matrix[w.id][m] = t;
            });
        }

        lastData = { workers, matrix };

        // Render table
        const tbody = $('ann-tbody');
        const rows = workers.map((w, i) => {
            const rowTotals = matrix[w.id];
            const yearTotal = Object.values(rowTotals).reduce((s, v) => s + v, 0);
            const cells = MONTHS.map((_, mi) => {
                const m = mi + 1;
                const v = rowTotals[m];
                return `<td class="text-center ${monthCellClass(v, currentYear, m)}">${v > 0 ? fmt(v) : ''}</td>`;
            }).join('');
            return `<tr>
        <td class="text-center text-muted" style="font-size:.8rem">${i + 1}</td>
        <td><span class="fw-semibold text-primary" style="font-size:.8rem">${w.id}</span> <span class="fw-semibold">${w.hoTen}</span></td>
        ${cells}
        <td class="text-center yc-total">${fmt(yearTotal)}</td>
      </tr>`;
        });
        tbody.innerHTML = rows.join('');

        // Render stats and top 3
        renderStats(workers, matrix);
    }

    function renderStats(workers, matrix) {
        let grandTotal = 0;
        let workerTotals = [];
        const monthTeamTotals = {};
        for (let m = 1; m <= 12; m++) monthTeamTotals[m] = 0;

        workers.forEach(w => {
            let t = 0;
            for (let m = 1; m <= 12; m++) {
                const val = matrix[w.id][m] || 0;
                t += val;
                monthTeamTotals[m] += val;
            }
            grandTotal += t;
            workerTotals.push({ worker: w, total: t });
        });

        // 1. Team Overview Stats
        const overviewYearEl = $('ann-overview-year');
        if (overviewYearEl) overviewYearEl.textContent = currentYear;

        const grandTotalEl = $('ann-stat-grand-total');
        if (grandTotalEl) grandTotalEl.textContent = fmt(grandTotal);

        const activeMonths = Object.values(monthTeamTotals).filter(v => v > 0).length || 1;
        const avgPerMonth = grandTotal > 0 ? (grandTotal / activeMonths) : 0;
        const avgMonthEl = $('ann-stat-avg-month');
        if (avgMonthEl) avgMonthEl.textContent = fmt(avgPerMonth);

        let peakMonth = 1;
        let maxMonthVal = 0;
        for (let m = 1; m <= 12; m++) {
            if (monthTeamTotals[m] > maxMonthVal) {
                maxMonthVal = monthTeamTotals[m];
                peakMonth = m;
            }
        }
        const peakMonthEl = $('ann-stat-peak-month');
        if (peakMonthEl) {
            peakMonthEl.textContent = maxMonthVal > 0 ? `Tháng ${peakMonth} (${fmt(maxMonthVal)} công)` : '—';
        }

        // 2. Top 3 Attendance
        workerTotals.sort((a, b) => b.total - a.total);
        const top3 = workerTotals.slice(0, 3).filter(item => item.total > 0);

        const top3Html = top3.map((item, idx) => {
            const medals = ['🥇', '🥈', '🥉'];
            const medal = medals[idx] || '';
            const color = idx === 0 ? '#b45309' : (idx === 1 ? '#475569' : '#b45309');
            const bg = idx === 0 ? '#fef3c7' : (idx === 1 ? '#f1f5f9' : '#ffedd5');
            return `
            <div class="d-flex align-items-center justify-content-between p-2 rounded" style="background:${bg}; border: 1px solid rgba(0,0,0,0.05)">
                <div class="d-flex align-items-center gap-3">
                    <span class="fs-4 drop-shadow-sm">${medal}</span>
                    <div>
                        <div class="fw-bold text-dark" style="font-size:.95rem">${item.worker.hoTen}</div>
                        <div class="text-muted" style="font-size:.75rem">${item.worker.phongBan || '—'}</div>
                    </div>
                </div>
                <div class="fw-bold" style="color:${color}; font-size:1.1rem">${fmt(item.total)} <span class="fw-normal" style="font-size:.75rem;opacity:.7">công</span></div>
            </div>`;
        }).join('');

        const listEl = $('ann-top3-list');
        if (listEl) {
            listEl.innerHTML = top3.length ? top3Html : '<div class="text-muted small py-2 text-center">Chưa có dữ liệu</div>';
        }

        // 3. Top 3 Advances
        const advYearEl = $('ann-adv-year');
        if (advYearEl) advYearEl.textContent = currentYear;

        const advances = typeof StorageManager.getAdvances === 'function' ? StorageManager.getAdvances() : [];
        const yearAdvances = advances.filter(a => a.date && a.date.startsWith(currentYear + '-'));

        const advTotals = {};
        yearAdvances.forEach(a => {
            advTotals[a.workerId] = (advTotals[a.workerId] || 0) + (parseFloat(a.amount) || 0);
        });

        const allWorkers = StorageManager.getWorkers();
        const advList = Object.keys(advTotals)
            .filter(wId => {
                // Chỉ lấy NV còn đang làm việc (active)
                const w = allWorkers.find(x => x.id === wId);
                return w && w.trangThai === 'active';
            })
            .map(wId => {
                const w = allWorkers.find(x => x.id === wId);
                return { worker: { hoTen: w.hoTen, phongBan: w.phongBan || '' }, total: advTotals[wId] };
            });

        advList.sort((a, b) => b.total - a.total);
        const top3Adv = advList.slice(0, 3).filter(item => item.total > 0);

        const advHtml = top3Adv.map((item, idx) => {
            const medals = ['🔥', '⚡', '💸'];
            const medal = medals[idx] || '';
            const bg = idx === 0 ? '#fee2e2' : (idx === 1 ? '#fef2f2' : '#fff5f5');
            return `
            <div class="d-flex align-items-center justify-content-between p-2 rounded" style="background:${bg}; border: 1px solid rgba(0,0,0,0.05)">
                <div class="d-flex align-items-center gap-3">
                    <span class="fs-4 drop-shadow-sm">${medal}</span>
                    <div>
                        <div class="fw-bold text-dark" style="font-size:.95rem">${item.worker.hoTen}</div>
                        <div class="text-muted" style="font-size:.75rem">${item.worker.phongBan || '—'}</div>
                    </div>
                </div>
                <div class="fw-bold text-danger" style="font-size:1.1rem">${item.total.toLocaleString('vi-VN')} <span class="fw-normal" style="font-size:.75rem;opacity:.7">đ</span></div>
            </div>`;
        }).join('');

        const advListEl = $('ann-top3-adv-list');
        if (advListEl) {
            advListEl.innerHTML = top3Adv.length ? advHtml : '<div class="text-muted small py-2 text-center">Chưa có ứng tiền trong năm này</div>';
        }
    }

    function monthCellClass(val, year, month) {
        const maxDays = new Date(year, month, 0).getDate();
        if (!val) return 'yc-zero';
        const ratio = val / maxDays;
        if (ratio >= .9) return 'yc-high';
        if (ratio >= .6) return 'yc-mid';
        return 'yc-low';
    }

    function fmt(n) {
        return Number.isInteger(n) ? n : parseFloat(n.toFixed(1));
    }

    function shortName(fullName) {
        const parts = fullName.trim().split(' ');
        if (parts.length <= 1) return fullName;
        return parts[parts.length - 1]; // last name for chart label
    }

    return { init, render };
})();
