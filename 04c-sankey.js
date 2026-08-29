    function renderSankeyChart(isUserInteraction = false) {
        const wrapper = $("sankeyWrapper");
        if (!wrapper) return;

        const fullData = apiCache[currentSymbol]?.financials;
        if (!fullData) {
            wrapper.classList.add("hidden");
            wrapper.classList.remove("flex");
            return;
        }
        
        const data = currentPeriod === "quarterly" ? fullData.qtr : fullData.ann;

        if (!data || !data.length) {
            wrapper.classList.add("hidden");
            wrapper.classList.remove("flex");
            return;
        }
        
        wrapper.classList.remove("hidden");
        wrapper.classList.add("flex");
        
        const canvas = $("sankeyCanvas");
        const select = $("sankeyYearSelect");
        if (!canvas || !select) return;

        if (isUserInteraction !== true) {
            const currentVal = select.value;
            select.innerHTML = "";
            let defaultVal = null;
            
            data.forEach(r => {
                const dStr = currentPeriod === 'annual' ? String(r.fiscalDateEnding).substring(0,4) : String(r.fiscalDateEnding).substring(0,7);
                const yNum = Number(String(r.fiscalDateEnding).substring(0,4));
                const isEst = yNum > CURRENT_YEAR;
                const opt = document.createElement("option");
                opt.value = r.fiscalDateEnding;
                opt.textContent = dStr + (isEst ? ' (Est)' : '');
                select.appendChild(opt);
                
                if (!defaultVal && yNum <= CURRENT_YEAR) {
                    defaultVal = r.fiscalDateEnding;
                }
            });
            if (currentVal && Array.from(select.options).some(o => o.value === currentVal)) {
                select.value = currentVal;
            } else if (defaultVal) {
                select.value = defaultVal;
            } else {
                select.value = data[0].fiscalDateEnding;
            }
        }
        
        const selectedVal = select.value;
        const latest = data.find(r => String(r.fiscalDateEnding) === selectedVal) || data[0]; 
        const scale = apiCache[currentSymbol]?.financials?.scale || 1;

        let rev = (getVal(latest, metrics.income["REVENUE"].k) || 0) * scale;
        if (rev <= 0) {
            wrapper.classList.add("hidden"); 
            wrapper.classList.remove("flex");
            return; 
        }

        const rawGp = (getVal(latest, metrics.income["GROSS INCOME"].k) || 0) * scale;
        const rawOp = (getVal(latest, metrics.income["EBIT"].k) || 0) * scale;
        const rawNp = (getVal(latest, metrics.income["NET INCOME"].k) || 0) * scale;

        const rect = canvas.parentElement.getBoundingClientRect();
        const width = rect.width || 800;
        const dpr = window.devicePixelRatio || 1;
        const canvasHeight = rect.height || 450; 
        
        canvas.width = width * dpr;
        canvas.height = canvasHeight * dpr;
        canvas.style.width = width + "px";
        canvas.style.height = canvasHeight + "px";
        
        const ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, canvasHeight);

        const isMobile = width < 640;
        const leftPadding = isMobile ? 20 : 40;
        const rightPadding = isMobile ? 20 : 40;
        const nodeWidth = isMobile ? 16 : 24;

        const milestones = [];
        milestones.push({ id: 'rev', title: "Revenue", raw: rev, val: rev });

        if (rawGp !== 0) {
            milestones.push({ id: 'gp', title: "Gross profit", raw: rawGp, val: Math.max(0, Math.min(rawGp, rev)), expTitle: "Cost of rev" });
        }

        if (rawOp !== 0) {
            let maxOp = milestones[milestones.length - 1].val;
            milestones.push({ id: 'op', title: "Operating profit", raw: rawOp, val: Math.max(0, Math.min(rawOp, maxOp)), expTitle: rawGp !== 0 ? "Op Expenses" : "Costs & Expenses" });
        }

        let maxNp = milestones[milestones.length - 1].val;
        milestones.push({ id: 'np', title: "Net profit", raw: rawNp, val: Math.max(0, Math.min(rawNp, maxNp)), expTitle: rawOp !== 0 ? "Tax / Other" : (rawGp !== 0 ? "Op & Other Exp" : "Total Expenses") });

        const numSteps = milestones.length - 1;
        const xStep = numSteps > 0 ? (width - leftPadding - rightPadding - nodeWidth) / numSteps : 0;

        const maxDrawHeight = canvasHeight * (isMobile ? 0.35 : 0.45); 
        const hScale = maxDrawHeight / rev;
        const bottomY = canvasHeight - (isMobile ? 60 : 80);

        milestones[0].x = leftPadding;
        milestones[0].y = isMobile ? 40 : 60; 
        milestones[0].h = milestones[0].val * hScale;

        for(let i = 1; i < milestones.length; i++) {
            let prev = milestones[i-1];
            let curr = milestones[i];
            
            curr.x = prev.x + xStep;
            curr.h = curr.val * hScale;
            curr.y = prev.y + (prev.h - curr.h) * 0.5 + (isMobile ? 10 : 15); 
            
            curr.expVal = prev.val - curr.val;
            curr.rawExpVal = prev.raw - curr.raw;
            curr.expH = curr.expVal * hScale;
            curr.expY = bottomY - curr.expH;
        }

        const isDark = document.documentElement.classList.contains("dark");
        const textColor = isDark ? "#ffffff" : "#111827"; 
        const marginColor = isDark ? "#9ca3af" : "#64748b"; 
        
        const positiveColor = "#2ee37e"; 
        const linkPosColor = isDark ? "rgba(46, 227, 126, 0.25)" : "rgba(46, 227, 126, 0.35)";
        
        const negativeColor = "#ff2d2d"; 
        const linkNegColor = isDark ? "rgba(255, 45, 45, 0.25)" : "rgba(255, 45, 45, 0.35)";
        
        const baseColor = "#3b82f6";

        const drawLink = (x1, y1, h1, x2, y2, h2, color) => {
            if(h1 <= 0.5 || h2 <= 0.5) return;
            const cp = (x2 - x1) * 0.45;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.bezierCurveTo(x1 + cp, y1, x2 - cp, y2, x2, y2);
            ctx.lineTo(x2, y2 + h2);
            ctx.bezierCurveTo(x2 - cp, y2 + h2, x1 + cp, y1 + h1, x1, y1 + h1);
            ctx.fillStyle = color;
            ctx.fill();
        };

        const drawNode = (x, y, h, color) => {
            if(h <= 0.5) return;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, nodeWidth, h);
        };

        const drawLabelTop = (x, yNode, title, val, pct, valColor) => {
            let drawX = x + nodeWidth/2;
            ctx.textAlign = "center";

            const titleFont = isMobile ? "bold 10px 'Inter'" : "bold 13px 'Inter'";
            const valFont = isMobile ? "bold 11px 'Inter'" : "bold 15px 'Inter'";
            const pctFont = isMobile ? "600 9px 'Inter'" : "600 11px 'Inter'";
            const yOffsetTitle = isMobile ? 25 : 40;
            const yOffsetVal = isMobile ? 12 : 20;

            ctx.font = titleFont;
            ctx.fillStyle = textColor;
            ctx.fillText(title, drawX, yNode - yOffsetTitle);
            
            ctx.font = valFont;
            ctx.fillStyle = valColor;
            ctx.fillText(fmt(val, true), drawX, yNode - yOffsetVal);
            
            if(pct) {
                ctx.font = pctFont;
                ctx.fillStyle = marginColor;
                ctx.fillText(pct, drawX, yNode - 4);
            }
        };
        
        const drawLabelBottom = (x, yNode, hNode, title, val) => {
            if (hNode <= 0.5 && Math.abs(val) < 1) return;
            ctx.textAlign = "center";
            let drawX = x + nodeWidth/2;
            let textY = yNode + Math.max(hNode, 0) + (isMobile ? 15 : 20);
            
            const titleFont = isMobile ? "bold 10px 'Inter'" : "bold 12px 'Inter'";
            const valFont = isMobile ? "bold 11px 'Inter'" : "bold 13px 'Inter'";

            ctx.font = titleFont;
            ctx.fillStyle = negativeColor;
            ctx.fillText(title, drawX, textY);
            
            ctx.font = valFont;
            ctx.fillText("(" + fmt(val, true) + ")", drawX, textY + (isMobile ? 12 : 16));
        };

        drawNode(milestones[0].x, milestones[0].y, milestones[0].h, baseColor);
        drawLabelTop(milestones[0].x, milestones[0].y, milestones[0].title, milestones[0].raw, "", baseColor);

        for(let i = 1; i < milestones.length; i++) {
            let prev = milestones[i-1];
            let curr = milestones[i];

            drawLink(prev.x + nodeWidth, prev.y, curr.h, curr.x, curr.y, curr.h, linkPosColor); 
            drawLink(prev.x + nodeWidth, prev.y + curr.h, curr.expH, curr.x, curr.expY, curr.expH, linkNegColor); 

            drawNode(curr.x, curr.y, curr.h, positiveColor); 
            drawNode(curr.x, curr.expY, curr.expH, negativeColor); 

            let pctStr = `${((curr.raw / rev) * 100).toFixed(1)}% margin`;
            drawLabelTop(curr.x, curr.y, curr.title, curr.raw, pctStr, positiveColor);
            drawLabelBottom(curr.x, curr.expY, curr.expH, curr.expTitle, curr.rawExpVal);
        }
    }
