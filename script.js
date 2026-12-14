// ============================================================
// BOOTSTRAP
// ============================================================
const loadingBar = document.querySelector('.loading-bar span');
let progress = 0;
const progressTimer = setInterval(() => {
    progress = Math.min(progress + Math.random() * 20, 92);
    if (loadingBar) loadingBar.style.width = progress + '%';
}, 180);

let DATA = null;
let lastActive = -1;

Promise.all([
    d3.json('./data/resumen.json'),
    new Promise(res => setTimeout(res, 900))
]).then(([data]) => {
    DATA = data;
    if (loadingBar) loadingBar.style.width = '100%';
    setTimeout(() => {
        document.getElementById('loading').classList.add('hidden');
        clearInterval(progressTimer);
        setupActiveStep();
        setupProgressBar();
        setupChapterNav();
        setupKeyboard();
    }, 500);
}).catch(err => {
    console.error('Error al cargar los datos:', err);
    clearInterval(progressTimer);
});

// ============================================================
// CONFIGURACIÓN D3
// ============================================================
const M = { top: 84, right: 90, bottom: 40, left: 200 };
const OW = 800, OH = 540;
const W = OW - M.left - M.right;
const H = OH - M.top - M.bottom;

const svg = d3.select('#chart')
    .append('g')
    .attr('transform', `translate(${M.left},${M.top})`);

const chartLayer = svg.append('g');
const donutGroup = chartLayer.append('g').attr('class', 'donut-group');
const barsGroup = chartLayer.append('g').attr('class', 'bars-group');
const lineGroup = chartLayer.append('g').attr('class', 'line-group');
const heatmapGroup = chartLayer.append('g').attr('class', 'heatmap-group');

const titleText = svg.append('text')
    .attr('class', 'chart-main-title')
    .attr('x', 0).attr('y', -46);

const subtitleText = svg.append('text')
    .attr('class', 'chart-sub-title')
    .attr('x', 0).attr('y', -24);

const x = d3.scaleLinear().range([0, W]);
const y = d3.scaleBand().range([0, H]).padding(0.28);

const xAxisGroup = svg.append('g')
    .attr('class', 'axis x-axis')
    .attr('transform', `translate(0,${H})`);

const yAxisGroup = svg.append('g')
    .attr('class', 'axis y-axis');

const GLOBAL = 37.49;

const fmtPct = (v, d = 1) => v.toFixed(d).replace('.', ',') + ' %';
const fmtDelta = (v) => {
    const s = v >= 0 ? '+' : '−';
    return s + Math.abs(v).toFixed(1).replace('.', ',') + ' pp';
};

const colorFor = (rate) => {
    if (rate < 25) return '#34D399';
    if (rate < 40) return '#FBBF24';
    return '#F87171';
};

// ============================================================
// SCROLL + DETECCIÓN DE PASO ACTIVO
// ============================================================
function setupActiveStep() {
    const steps = document.querySelectorAll('.step');
    if (!steps.length) return;

    let ticking = false;

    function computeActive() {
        const scrolly = document.getElementById('scrolly');
        const scrollyRect = scrolly.getBoundingClientRect();
        const onHero = scrollyRect.top > window.innerHeight * 0.5;

        if (onHero) {
            if (lastActive !== -1) {
                lastActive = -1;
                steps.forEach(s => s.classList.remove('active'));
            }
            return;
        }

        const mid = window.innerHeight * 0.5;
        let bestIdx = 0;
        let bestDist = Infinity;
        steps.forEach((s, i) => {
            const r = s.getBoundingClientRect();
            const center = r.top + r.height / 2;
            const dist = Math.abs(center - mid);
            if (dist < bestDist) {
                bestDist = dist;
                bestIdx = i;
            }
        });

        if (bestIdx !== lastActive) {
            lastActive = bestIdx;
            steps.forEach((s, i) => s.classList.toggle('active', i === bestIdx));
            updateHeader(steps[bestIdx]);
            updateChapterDots(bestIdx);
            drawStep(bestIdx, DATA);
        }
    }

    function onScroll() {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                computeActive();
                ticking = false;
            });
            ticking = true;
        }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    requestAnimationFrame(() => { computeActive(); });
}

function updateHeader(stepEl) {
    if (!stepEl) return;
    document.getElementById('chapter-num').textContent = stepEl.dataset.chapterNum || '01';
    document.getElementById('chapter-name').textContent = stepEl.dataset.chapter || '';
    const idx = +stepEl.dataset.step;
    document.getElementById('chart-progress-text').textContent = `${idx + 1} / 8`;
}

function updateChapterDots(idx) {
    document.querySelectorAll('.chapter-dot').forEach((dot, i) => {
        dot.classList.toggle('active', i === idx);
    });
}

// ============================================================
// PROGRESO
// ============================================================
function setupProgressBar() {
    const bar = document.getElementById('progress-bar');
    const nav = document.getElementById('chapter-nav');

    window.addEventListener('scroll', () => {
        const top = window.scrollY;
        const h = document.documentElement.scrollHeight - window.innerHeight;
        const p = h > 0 ? (top / h) * 100 : 0;
        bar.style.width = p + '%';

        const scrolly = document.getElementById('scrolly');
        if (scrolly) {
            const r = scrolly.getBoundingClientRect();
            const inScrolly = r.top < window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.5;
            nav.classList.toggle('visible', inScrolly);
        }
    }, { passive: true });
}

// ============================================================
// NAVEGACIÓN
// ============================================================
function setupChapterNav() {
    document.querySelectorAll('.chapter-dot').forEach((dot, i) => {
        dot.addEventListener('click', () => scrollToStep(i));
    });
}

function setupKeyboard() {
    document.addEventListener('keydown', (e) => {
        const key = e.key;
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return;

        const forward = key === 'ArrowRight' || key === 'ArrowDown';
        const steps = document.querySelectorAll('.step');
        const total = steps.length;
        if (!total) return;

        e.preventDefault();

        if (forward) {
            if (lastActive === -1) {
                scrollToStep(0);
            } else if (lastActive < total - 1) {
                scrollToStep(lastActive + 1);
            }
        } else {
            if (lastActive === -1) {
                // Ya en el hero
            } else if (lastActive === 0) {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                scrollToStep(lastActive - 1);
            }
        }
    });
}

function scrollToStep(idx) {
    const steps = document.querySelectorAll('.step');
    const target = steps[idx];
    if (!target) return;

    const rect = target.getBoundingClientRect();
    const scrollTo = window.scrollY + rect.top;

    window.scrollTo({ top: Math.max(0, scrollTo), behavior: 'smooth' });
}

// ============================================================
// ROUTER DE PASOS
// ============================================================
function drawStep(idx, data) {
    const recs = document.getElementById('recs-overlay');
    const svgEl = document.getElementById('chart');

    if (idx === 7) {
        svgEl.style.opacity = '0';
        svgEl.style.pointerEvents = 'none';
        recs.classList.add('visible');
        recs.setAttribute('aria-hidden', 'false');
        return;
    }

    svgEl.style.opacity = '1';
    svgEl.style.pointerEvents = 'auto';
    recs.classList.remove('visible');
    recs.setAttribute('aria-hidden', 'true');

    donutGroup.style('display', 'none');
    barsGroup.style('display', 'none');
    lineGroup.style('display', 'none');
    heatmapGroup.style('display', 'none');

    if (idx === 0) {
        donutGroup.style('display', null);
        drawGlobal(data);
    } else if (idx === 1) {
        barsGroup.style('display', null);
        drawBars(data.lead_time, 'Cancelación por antelación', 'A más días entre reserva y llegada, mayor probabilidad de cancelar');
    } else if (idx === 2) {
        lineGroup.style('display', null);
        drawLine(data.month);
    } else if (idx === 3) {
        heatmapGroup.style('display', null);
        drawHeatmap(data.heatmap);
    } else if (idx === 4) {
        barsGroup.style('display', null);
        drawBars(data.origen, 'Cancelación según origen', 'El cliente local cancela más del doble que el internacional');
    } else if (idx === 5) {
        barsGroup.style('display', null);
        drawBars(data.solicitudes, 'El efecto de pedir algo especial', 'Una sola solicitud reduce la cancelación a la mitad', { climax: true });
    } else if (idx === 6) {
        barsGroup.style('display', null);
        drawBars(data.hotel, 'Cancelación por tipo de hotel', 'El hotel urbano asume más riesgo que el resort');
    }
}

// ============================================================
// DONUT GLOBAL
// ============================================================
function drawGlobal(data) {
    donutGroup.selectAll('*').remove();
    xAxisGroup.style('opacity', 0);
    yAxisGroup.style('opacity', 0);

    titleText.text('Tasa global de cancelación');
    subtitleText.text('44.009 reservas canceladas sobre 117.395 totales');

    const cx = W / 2 + 20;
    const cy = H / 2 + 10;
    const innerR = 104;
    const outerR = 136;
    const fullAngle = 2 * Math.PI;

    const arc = d3.arc().innerRadius(innerR).outerRadius(outerR).cornerRadius(4);
    const arcBg = d3.arc().innerRadius(innerR).outerRadius(outerR);

    donutGroup.append('path')
        .attr('transform', `translate(${cx},${cy})`)
        .attr('d', arcBg({ startAngle: 0, endAngle: fullAngle }))
        .attr('fill', 'rgba(255,255,255,0.06)');

    const targetAngle = (data.global.tasa_cancelacion / 100) * fullAngle;
    const completedCount = data.global.total_reservas - data.global.canceladas;
    const completedRate = 100 - data.global.tasa_cancelacion;

    const arcComplete = donutGroup.append('path')
        .attr('class', 'donut-arc')
        .attr('transform', `translate(${cx},${cy})`)
        .attr('fill', '#34D399')
        .on('mousemove', (event) => showDonutTooltip(event, 'Completadas', completedCount, completedRate))
        .on('mouseleave', hideTooltip);

    const arcCancel = donutGroup.append('path')
        .attr('class', 'donut-arc')
        .attr('transform', `translate(${cx},${cy})`)
        .attr('fill', '#F87171')
        .on('mousemove', (event) => showDonutTooltip(event, 'Canceladas', data.global.canceladas, data.global.tasa_cancelacion))
        .on('mouseleave', hideTooltip);

    arcCancel.transition()
        .duration(1600).ease(d3.easeCubicOut)
        .attrTween('d', function () {
            const i = d3.interpolate(0, targetAngle);
            return (t) => arc({ startAngle: 0, endAngle: i(t) });
        });

    arcComplete.transition()
        .duration(1600).ease(d3.easeCubicOut)
        .attrTween('d', function () {
            const i = d3.interpolate(0, targetAngle);
            return (t) => arc({ startAngle: i(t), endAngle: fullAngle });
        });

    const num = donutGroup.append('text')
        .attr('class', 'big-number')
        .attr('x', cx).attr('y', cy + 12)
        .attr('text-anchor', 'middle')
        .text('0,0 %');

    num.transition().duration(1600)
        .tween('text', function () {
            const i = d3.interpolateNumber(0, data.global.tasa_cancelacion);
            return function (t) {
                this.textContent = i(t).toFixed(1).replace('.', ',') + ' %';
            };
        });

    donutGroup.append('text')
        .attr('class', 'big-number-label')
        .attr('x', cx).attr('y', cy + 38)
        .attr('text-anchor', 'middle')
        .text('de las reservas');

    donutGroup.append('text')
        .attr('class', 'donut-caption')
        .attr('x', cx).attr('y', cy + 185)
        .attr('text-anchor', 'middle')
        .text('44.009 canceladas · 73.386 completadas');
}

// ============================================================
// BARRAS
// ============================================================
function drawBars(dataset, title, subtitle, opts = {}) {
    titleText.text(title);
    subtitleText.text(subtitle);

    barsGroup.selectAll('.bar').classed('pinned', false).classed('dimmed', false);
    barsGroup.selectAll('.climax-label').remove();

    y.padding(dataset.length <= 3 ? 0.55 : 0.28);
    y.domain(dataset.map(d => d.tipo));
    const maxVal = d3.max(dataset, d => Math.max(d.tasa, GLOBAL));
    x.domain([0, maxVal * 1.05]).nice();

    xAxisGroup.style('opacity', 1)
        .transition().duration(600)
        .call(d3.axisBottom(x).ticks(5).tickFormat(d => d + ' %'));

    xAxisGroup.selectAll('.tick line')
        .attr('stroke', 'rgba(255,255,255,0.06)')
        .attr('y1', -H).attr('y2', 0);

    xAxisGroup.selectAll('.tick text').attr('dy', '1.4em');

    yAxisGroup.style('opacity', 1)
        .transition().duration(600)
        .call(d3.axisLeft(y).tickSize(0).tickPadding(14));

    yAxisGroup.selectAll('.tick text')
        .attr('font-size', '13px')
        .attr('font-weight', '600')
        .attr('fill', '#E2E8F0');

    const refData = barsGroup.selectAll('.ref-line').data([GLOBAL]);
    refData.exit().remove();
    refData.enter()
        .append('line')
        .attr('class', 'ref-line')
        .merge(refData)
        .transition().duration(600)
        .attr('x1', x(GLOBAL)).attr('x2', x(GLOBAL))
        .attr('y1', -8).attr('y2', H);

    const bars = barsGroup.selectAll('.bar').data(dataset, d => d.tipo);

    bars.exit().transition().duration(400).attr('width', 0).attr('opacity', 0).remove();

    const barsEnter = bars.enter()
        .append('rect')
        .attr('class', 'bar')
        .attr('x', 0)
        .attr('y', d => y(d.tipo))
        .attr('height', y.bandwidth())
        .attr('width', 0)
        .attr('rx', 4)
        .attr('fill', d => colorFor(d.tasa))
        .attr('opacity', 0);

    const barsMerge = barsEnter.merge(bars);

    barsMerge
        .on('mousemove', function (event, d) { showBarTooltip(event, d); })
        .on('mouseleave', hideTooltip)
        .on('click', function (event, d) {
            const thisBar = d3.select(this);
            const wasPinned = thisBar.classed('pinned');
            barsGroup.selectAll('.bar').classed('pinned', false).classed('dimmed', false);
            if (!wasPinned) {
                thisBar.classed('pinned', true);
                barsGroup.selectAll('.bar')
                    .filter(function () { return this !== thisBar.node(); })
                    .classed('dimmed', true);
            }
        });

    barsMerge.transition().duration(750).ease(d3.easeCubicOut)
        .attr('y', d => y(d.tipo))
        .attr('height', y.bandwidth())
        .attr('width', d => x(d.tasa))
        .attr('fill', d => colorFor(d.tasa))
        .attr('opacity', 1);

    const labels = barsGroup.selectAll('.bar-label').data(dataset, d => d.tipo);
    labels.exit().transition().duration(300).attr('opacity', 0).remove();

    labels.enter()
        .append('text')
        .attr('class', 'bar-label')
        .attr('x', 0)
        .attr('y', d => y(d.tipo) + y.bandwidth() / 2)
        .attr('dy', '0.35em')
        .attr('opacity', 0)
        .merge(labels)
        .transition().duration(750).ease(d3.easeCubicOut)
        .attr('y', d => y(d.tipo) + y.bandwidth() / 2)
        .attr('x', d => x(d.tasa) + 12)
        .attr('opacity', 1)
        .text(d => fmtPct(d.tasa));

    if (opts.climax && dataset.length >= 2) {
        const first = dataset[0];
        const second = dataset[1];
        const drop = first.tasa - second.tasa;
        if (drop > 0) {
            barsGroup.append('text')
                .attr('class', 'climax-label')
                .attr('x', x(second.tasa))
                .attr('y', y(first.tipo) + y.bandwidth() / 2 - 12)
                .attr('text-anchor', 'start')
                .attr('dx', 8)
                .attr('opacity', 0)
                .text('−' + drop.toFixed(1).replace('.', ',') + ' pp')
                .transition().delay(1000).duration(400).attr('opacity', 1);
        }
    }
}

// ============================================================
// LÍNEA
// ============================================================
function drawLine(data) {
    lineGroup.selectAll('*').remove();
    xAxisGroup.style('opacity', 0);
    yAxisGroup.style('opacity', 0);

    titleText.text('Cancelación por mes de llegada');
    subtitleText.text('El riesgo no es constante: entre el 31 % y el 42 % según el mes');

    const xS = d3.scalePoint().domain(data.map(d => d.mes)).range([20, W - 20]).padding(0.5);
    const yS = d3.scaleLinear().domain([30, 45]).range([H - 10, 10]);

    [30, 35, 40, 45].forEach(t => {
        lineGroup.append('line')
            .attr('x1', 0).attr('x2', W)
            .attr('y1', yS(t)).attr('y2', yS(t))
            .attr('stroke', 'rgba(255,255,255,0.06)')
            .attr('stroke-dasharray', '2 4');

        lineGroup.append('text')
            .attr('x', -10).attr('y', yS(t)).attr('dy', '0.35em')
            .attr('text-anchor', 'end')
            .attr('font-family', 'var(--font-mono)')
            .attr('font-size', '11px').attr('fill', '#64748B')
            .text(t + ' %');
    });

    data.forEach(d => {
        lineGroup.append('text')
            .attr('x', xS(d.mes)).attr('y', H + 15)
            .attr('text-anchor', 'middle')
            .attr('font-family', 'var(--font-sans)')
            .attr('font-size', '11px').attr('font-weight', '500')
            .attr('fill', '#94A3B8')
            .text(d.mes);
    });

    lineGroup.append('line')
        .attr('x1', 0).attr('x2', W)
        .attr('y1', yS(GLOBAL)).attr('y2', yS(GLOBAL))
        .attr('stroke', '#F87171')
        .attr('stroke-width', 1.3)
        .attr('stroke-dasharray', '5 5')
        .attr('opacity', 0.55);

    lineGroup.append('text')
        .attr('x', W - 4).attr('y', yS(GLOBAL) - 6)
        .attr('text-anchor', 'end')
        .attr('font-family', 'var(--font-mono)')
        .attr('font-size', '10px').attr('font-weight', '700')
        .attr('fill', '#F87171').attr('opacity', 0.8)
        .text('media 37,5 %');

    const areaGen = d3.area()
        .x(d => xS(d.mes)).y0(H).y1(d => yS(d.tasa))
        .curve(d3.curveMonotoneX);

    lineGroup.append('path')
        .datum(data)
        .attr('fill', 'rgba(96, 165, 250, 0.15)')
        .attr('d', areaGen);

    const lineGen = d3.line()
        .x(d => xS(d.mes)).y(d => yS(d.tasa))
        .curve(d3.curveMonotoneX);

    const linePath = lineGroup.append('path')
        .datum(data)
        .attr('fill', 'none')
        .attr('stroke', '#60A5FA')
        .attr('stroke-width', 2.5)
        .attr('d', lineGen);

    const totalLength = linePath.node().getTotalLength();
    linePath
        .attr('stroke-dasharray', totalLength + ' ' + totalLength)
        .attr('stroke-dashoffset', totalLength)
        .transition().duration(1400).ease(d3.easeCubicOut)
        .attr('stroke-dashoffset', 0);

    const minVal = d3.min(data, d => d.tasa);
    const maxVal = d3.max(data, d => d.tasa);

    data.forEach(d => {
        const isMin = d.tasa === minVal;
        const isMax = d.tasa === maxVal;

        lineGroup.append('circle')
            .attr('class', 'line-point')
            .attr('cx', xS(d.mes)).attr('cy', yS(d.tasa))
            .attr('r', isMin || isMax ? 6 : 4)
            .attr('fill', isMin ? '#34D399' : isMax ? '#F87171' : '#60A5FA')
            .attr('stroke', '#0B1220')
            .attr('stroke-width', 2)
            .attr('opacity', 0)
            .on('mousemove', (event) => showLineTooltip(event, d))
            .on('mouseleave', hideTooltip)
            .transition().delay(1200).duration(400).attr('opacity', 1);

        if (isMin || isMax) {
            lineGroup.append('text')
                .attr('x', xS(d.mes)).attr('y', yS(d.tasa) - 14)
                .attr('text-anchor', 'middle')
                .attr('font-family', 'var(--font-mono)')
                .attr('font-size', '11px').attr('font-weight', '700')
                .attr('fill', isMin ? '#34D399' : '#F87171')
                .attr('opacity', 0)
                .text(d.tasa.toFixed(1).replace('.', ',') + ' %')
                .transition().delay(1400).duration(400).attr('opacity', 1);
        }
    });
}

// ============================================================
// HEATMAP
// ============================================================
function drawHeatmap(data) {
    heatmapGroup.selectAll('*').remove();
    xAxisGroup.style('opacity', 0);
    yAxisGroup.style('opacity', 0);

    titleText.text('Antelación × segmento');
    subtitleText.text('El canal directo resiste; grupos y agencias online se disparan');

    const leadLabels = {
        '0-7': '0–7 días',
        '8-30': '8–30 días',
        '31-90': '31–90 días',
        '91-180': '91–180 días',
        '+180': '+180 días'
    };

    const leftPad = 110;
    const topPad = 48;

    const xS = d3.scaleBand()
        .domain(data.segments)
        .range([leftPad, W])
        .padding(0.05);

    const yS = d3.scaleBand()
        .domain(data.lead_bins)
        .range([topPad, H])
        .padding(0.05);

    // Column labels (horizontales, centradas encima de cada columna y en dos líneas si hace falta)
    data.segments.forEach(seg => {
        const cx = xS(seg) + xS.bandwidth() / 2;
        const cy = topPad - 12;
        const words = seg.split(' ');
        const label = heatmapGroup.append('text')
            .attr('x', cx)
            .attr('y', words.length > 1 ? cy - 11 : cy)
            .attr('text-anchor', 'middle')
            .attr('font-family', 'var(--font-sans)')
            .attr('font-size', '11px')
            .attr('font-weight', '600')
            .attr('fill', '#94A3B8');

        if (words.length > 1) {
            label.append('tspan').attr('x', cx).attr('dy', '0').text(words[0]);
            label.append('tspan').attr('x', cx).attr('dy', '1.15em').text(words.slice(1).join(' '));
        } else {
            label.text(seg);
        }
    });

    // Row labels
    data.lead_bins.forEach(bin => {
        heatmapGroup.append('text')
            .attr('x', leftPad - 12)
            .attr('y', yS(bin) + yS.bandwidth() / 2)
            .attr('dy', '0.35em')
            .attr('text-anchor', 'end')
            .attr('font-family', 'var(--font-sans)')
            .attr('font-size', '12px')
            .attr('font-weight', '600')
            .attr('fill', '#E2E8F0')
            .text(leadLabels[bin]);
    });

    const cells = [];
    data.lead_bins.forEach((bin, i) => {
        data.segments.forEach((seg, j) => {
            cells.push({ lead: bin, seg: seg, value: data.values[i][j] });
        });
    });

    const cellGroups = heatmapGroup.selectAll('.heatmap-cell-group')
        .data(cells)
        .enter()
        .append('g')
        .attr('class', 'heatmap-cell-group');

    cellGroups.append('rect')
        .attr('class', 'heatmap-cell')
        .attr('x', d => xS(d.seg))
        .attr('y', d => yS(d.lead))
        .attr('width', xS.bandwidth())
        .attr('height', yS.bandwidth())
        .attr('rx', 6)
        .attr('fill', d => d.value === null ? 'rgba(255,255,255,0.04)' : colorFor(d.value))
        .attr('opacity', 0)
        .on('mousemove', (event, d) => showHeatmapTooltip(event, d, leadLabels))
        .on('mouseleave', hideTooltip)
        .transition().duration(500).ease(d3.easeCubicOut)
        .attr('opacity', 0.88);

    cellGroups.append('text')
        .attr('x', d => xS(d.seg) + xS.bandwidth() / 2)
        .attr('y', d => yS(d.lead) + yS.bandwidth() / 2)
        .attr('dy', '0.35em')
        .attr('text-anchor', 'middle')
        .attr('font-family', 'var(--font-mono)')
        .attr('font-size', '16px')
        .attr('font-weight', '700')
        .attr('fill', d => d.value === null ? '#64748B' : '#0B1220')
        .attr('opacity', 0)
        .text(d => d.value === null ? '—' : d.value.toFixed(1).replace('.', ',') + ' %')
        .transition().delay(300).duration(500).attr('opacity', 1);
}

// ============================================================
// TOOLTIPS
// ============================================================
function ensureTooltip() {
    let tooltip = document.getElementById('chart-tooltip');
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = 'chart-tooltip';
        document.getElementById('chart-card').appendChild(tooltip);
    }
    return tooltip;
}

function positionTooltip(tooltip, event) {
    const card = document.getElementById('chart-card');
    const rect = card.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    tooltip.classList.add('visible');

    const tw = tooltip.offsetWidth || 220;
    const th = tooltip.offsetHeight || 90;
    let left = x + 14;
    let top = y - th - 12;

    if (left + tw > rect.width - 10) left = x - tw - 14;
    if (left < 10) left = 10;
    if (top < 10) top = y + 18;

    tooltip.style.left = left + 'px';
    tooltip.style.top = top + 'px';
}

function showBarTooltip(event, d) {
    const tooltip = ensureTooltip();
    const delta = d.tasa - GLOBAL;
    const deltaClass = delta > 0 ? 'positive' : 'negative';
    const desc = d.desc ? `<div class="tt-desc">${d.desc}</div>` : '';
    tooltip.innerHTML = `
        <div class="tt-label">${d.tipo}</div>
        ${desc}
        <div class="tt-value">${fmtPct(d.tasa)}</div>
        <div class="tt-delta ${deltaClass}">${fmtDelta(delta)} vs media global</div>
    `;
    positionTooltip(tooltip, event);
}

function showDonutTooltip(event, label, count, rate) {
    const tooltip = ensureTooltip();
    const desc = label === 'Canceladas'
        ? 'Reservas que no se materializan'
        : 'Reservas que sí se completan';
    tooltip.innerHTML = `
        <div class="tt-label">${label}</div>
        <div class="tt-desc">${desc}</div>
        <div class="tt-value">${count.toLocaleString('es-ES')} · ${fmtPct(rate)}</div>
    `;
    positionTooltip(tooltip, event);
}

function showLineTooltip(event, d) {
    const tooltip = ensureTooltip();
    const monthNames = {
        'Ene': 'Enero', 'Feb': 'Febrero', 'Mar': 'Marzo', 'Abr': 'Abril',
        'May': 'Mayo', 'Jun': 'Junio', 'Jul': 'Julio', 'Ago': 'Agosto',
        'Sep': 'Septiembre', 'Oct': 'Octubre', 'Nov': 'Noviembre', 'Dic': 'Diciembre'
    };
    tooltip.innerHTML = `
        <div class="tt-label">${monthNames[d.mes] || d.mes}</div>
        <div class="tt-desc">Tasa de cancelación</div>
        <div class="tt-value">${fmtPct(d.tasa)}</div>
    `;
    positionTooltip(tooltip, event);
}

function showHeatmapTooltip(event, d, labels) {
    if (d.value === null) return;
    const tooltip = ensureTooltip();
    const risk = d.value < 25 ? 'Bajo' : d.value < 40 ? 'Medio' : 'Alto';
    const riskColor = d.value < 25 ? '#34D399' : d.value < 40 ? '#FBBF24' : '#F87171';
    tooltip.innerHTML = `
        <div class="tt-label">${d.seg}</div>
        <div class="tt-desc">${labels[d.lead]}</div>
        <div class="tt-value">${fmtPct(d.value)}</div>
        <div class="tt-delta" style="color: ${riskColor}">Riesgo ${risk.toLowerCase()}</div>
    `;
    positionTooltip(tooltip, event);
}

function hideTooltip() {
    const tooltip = document.getElementById('chart-tooltip');
    if (tooltip) tooltip.classList.remove('visible');
}