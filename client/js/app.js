const API_URL = 'http://localhost:3000/api';

const app = {
    // --- Authentication ---
    handleRegister: async (e) => {
        e.preventDefault();
        const name = document.getElementById('name').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const role = document.getElementById('role').value;

        try {
            const res = await fetch(`${API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password, role })
            });
            const data = await res.json();
            if (res.ok) {
                alert('Registration successful! Please login.');
                window.location.href = 'login.html';
            } else {
                document.getElementById('error-msg').textContent = data.error;
            }
        } catch (err) {
            console.error(err);
        }
    },

    handleLogin: async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;

        try {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            if (res.ok) {
                sessionStorage.setItem('token', data.token);
                sessionStorage.setItem('user', JSON.stringify(data.user));
                window.location.href = 'dashboard.html';
            } else {
                document.getElementById('error-msg').textContent = data.error;
            }
        } catch (err) {
            console.error(err);
        }
    },

    logout: () => {
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        window.location.href = 'index.html';
    },

    getUser: () => {
        const userStr = sessionStorage.getItem('user');
        return userStr ? JSON.parse(userStr) : null;
    },

    checkAuth: () => {
        const user = app.getUser();
        if (user) {
            const authLinks = document.getElementById('auth-links');
            if (authLinks) authLinks.style.display = 'none';
            const userMenu = document.getElementById('user-menu');
            if (userMenu) userMenu.style.display = 'flex';
            const logoutBtn = document.getElementById('logout-btn');
            if (logoutBtn) logoutBtn.addEventListener('click', app.logout);
        }
    },

    // --- Dashboard Specifics ---
    initDashboard: async () => {
        const user = app.getUser();

        if (!user) {
            window.location.href = 'login.html';
            return;
        }

        // Verify Token Validity Immediately
        const token = sessionStorage.getItem('token');
        try {
            const res = await fetch(`${API_URL}/notifications`, { method: 'HEAD', headers: { 'Authorization': `Bearer ${token}` } });
            if (res.status === 401 || res.status === 403) {
                app.logout();
                return;
            }
        } catch (e) { console.error("Auth verify failed", e); }

        // Basic Info
        document.getElementById('user-name').textContent = user.name;
        document.getElementById('user-avatar').textContent = user.name.charAt(0).toUpperCase();
        document.getElementById('role-badge').textContent = user.role;
        document.getElementById('dash-logout').addEventListener('click', app.logout);

        // Role restriction for sidebar
        if (user.role === 'visitor') {
            const menuListings = document.getElementById('menu-listings');
            if (menuListings) menuListings.style.display = 'none';

            const menuOverview = document.getElementById('menu-overview');
            if (menuOverview) menuOverview.style.display = 'none';

            const overviewTab = document.getElementById('overview');
            if (overviewTab) {
                overviewTab.style.display = 'none';
                overviewTab.classList.remove('active');
            }

            // Switch to Visits tab by default
            const visitsTabItem = document.querySelector('[data-tab="visits"]');
            if (visitsTabItem) {
                // Remove active from all
                document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

                // Set active
                visitsTabItem.classList.add('active');
                const visitsContent = document.getElementById('visits');
                if (visitsContent) {
                    visitsContent.classList.add('active');
                    visitsContent.style.display = 'block'; // Force block in case generic class doesn't catch
                }
            }
        } else if (user.role === 'admin') {
            // Admin sees user management/overview/visits but NOT "My Listings" menu for themselves
            const qaAdd = document.getElementById('qa-add-listing');
            if (qaAdd) qaAdd.style.display = 'none';
            const btnAdd = document.getElementById('btn-add-listing');
            if (btnAdd) btnAdd.style.display = 'none';

            // Hide Listings Menu
            const menuListings = document.getElementById('menu-listings');
            if (menuListings) menuListings.style.display = 'none';
        }

        app.initDashMobileMenu(); // Init Mobile Toggle

        // Add Property Handler (Agent/Admin)
        const addPropForm = document.getElementById('dash-add-prop-form');
        if (addPropForm) addPropForm.addEventListener('submit', app.handleDashAddProperty);

        // Sidebar Tabs
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

                item.classList.add('active');
                const tabId = item.getAttribute('data-tab');
                document.getElementById(tabId).classList.add('active');
            });
        });

        // Load Data
        if (user.role !== 'visitor') {
            app.loadDashboardStats();
        }
        app.loadDashboardVisits();

        // Agents and Admins manage listings
        if (user.role === 'agent' || user.role === 'admin') {
            app.loadDashboardListings();
        }

        if (user.role === 'admin') {
            document.getElementById('menu-users').style.display = 'block';
            app.loadDashboardUsers();
        }
        if (user.role === 'admin') {
            document.getElementById('menu-users').style.display = 'block';
            app.loadDashboardUsers();
        }

        // Notifications
        app.loadNotifications();
        // Poll for notifications every 30s
        setInterval(app.loadNotifications, 30000);
    },

    loadDashboardUsers: async () => {
        const token = sessionStorage.getItem('token');
        try {
            const res = await fetch(`${API_URL}/users`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401 || res.status === 403) return app.logout();
            if (!res.ok) return;
            const users = await res.json();
            const table = document.querySelector('#all-users-table tbody');
            table.innerHTML = '';

            users.forEach(u => {
                table.innerHTML += `
                    <tr>
                        <td>#${u.id}</td>
                        <td>${u.name}</td>
                        <td>${u.email}</td>
                        <td><span class="status-badge" style="background: rgba(255,255,255,0.1);">${u.role}</span></td>
                        <td>
                            ${u.role !== 'admin' ?
                        `<button onclick="app.deleteUser(${u.id})" class="btn" style="padding: 5px 10px; font-size: 0.8rem; background: rgba(255,0,0,0.2); border:none;">Delete</button>`
                        : '<small>Protected</small>'}
                        </td>
                    </tr>
                `;
            });
        } catch (e) { console.error(e); }
    },

    deleteUser: async (id) => {
        if (!confirm('Are you sure you want to delete this user?')) return;
        const token = sessionStorage.getItem('token');
        await fetch(`${API_URL}/users/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        app.loadDashboardUsers();
    },

    loadDashboardStats: async () => {
        const token = sessionStorage.getItem('token');
        try {
            const res = await fetch(`${API_URL}/stats`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401 || res.status === 403) return app.logout();

            if (res.ok) {
                const data = await res.json();
                app.updateStatCard('stat-properties', data.totalProperties || 0, 'trend-props', data.propTrend || 0);
                app.updateStatCard('stat-visits', data.scheduledVisits || 0, 'trend-visits', data.visitTrend || 0);
                app.updateStatCard('stat-leads', data.activeLeads || 0, 'trend-leads', data.leadTrend || 0);

                app.renderChart(data);
            }
        } catch (e) { console.error(e); }
    },

    updateStatCard: (id, value, trendId, trendVal) => {
        const el = document.getElementById(id);
        if (el) app.animateNumbers(id, value, 1000);

        // Update Trend visualization if elements exist
        if (el && el.parentElement) {
            const trendContainer = el.parentElement.querySelector('.trend-indicator');
            if (trendContainer) {
                const isPositive = trendVal >= 0;
                trendContainer.className = `trend-indicator ${isPositive ? 'trend-up' : 'trend-down'}`;
                trendContainer.innerHTML = `<i class="fas fa-arrow-${isPositive ? 'up' : 'down'}"></i> ${Math.abs(trendVal)}% vs last period`;
            }
        }
    },

    loadDashboardVisits: async () => {
        const token = sessionStorage.getItem('token');
        const user = app.getUser();
        try {
            const res = await fetch(`${API_URL}/visits`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401 || res.status === 403) return app.logout();
            const visits = await res.json();

            const recentTable = document.querySelector('#recent-visits-table tbody');
            const allTable = document.querySelector('#all-visits-table tbody');
            const visitsGrid = document.getElementById('visits-grid');
            const visitsTableContainer = document.getElementById('visits-table-container');

            // Toggle view based on role
            if (user.role === 'visitor') {
                if (visitsTableContainer) visitsTableContainer.style.display = 'none';
                if (visitsGrid) {
                    visitsGrid.style.display = 'grid';
                    visitsGrid.innerHTML = '';
                    if (visits.length === 0) {
                        visitsGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 2rem;">
                            <i class="fas fa-calendar-times" style="font-size: 3rem; margin-bottom: 1rem;"></i>
                            <p>No visits scheduled yet. Browse listings to request a tour!</p>
                        </div>`;
                    }
                }
            } else {
                if (visitsTableContainer) visitsTableContainer.style.display = 'block';
                if (visitsGrid) visitsGrid.style.display = 'none';
                if (allTable) allTable.innerHTML = '';
            }

            if (recentTable) recentTable.innerHTML = '';

            // Sort by date desc
            visits.reverse();

            // Status Icon Map
            const statusIcons = {
                'pending': '<i class="fas fa-clock"></i>',
                'confirmed': '<i class="fas fa-check-circle"></i>',
                'accepted': '<i class="fas fa-check-circle"></i>',
                'rejected': '<i class="fas fa-times-circle"></i>'
            };

            visits.forEach((v, index) => {
                const statusClass = `status-${v.status}`;
                const icon = statusIcons[v.status] || '';

                if (user.role === 'visitor') {
                    // Render Card for Visitor
                    if (visitsGrid) {
                        const card = document.createElement('div');
                        card.className = 'glass animate-slide-drop';
                        card.style.overflow = 'hidden';
                        card.style.animationDelay = `${index * 100}ms`;

                        // Fallback image if not present (server update handles this)
                        const imgSrc = v.image_url || 'https://via.placeholder.com/400x200?text=Property';

                        card.innerHTML = `
                            <div style="height: 150px; background: url('${imgSrc}') center/cover;">
                                <div style="width: 100%; height: 100%; background: linear-gradient(to top, rgba(0,0,0,0.8), transparent); padding: 1rem; display: flex; align-items: flex-end;">
                                    <div>
                                        <h4 style="margin: 0; text-shadow: 0 2px 4px rgba(0,0,0,0.5);">${v.property_title}</h4>
                                        <small style="color: #ddd;"><i class="fas fa-map-marker-alt"></i> ${v.location}</small>
                                    </div>
                                </div>
                            </div>
                            <div style="padding: 1.5rem;">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                                    <div style="display: flex; align-items: center; gap: 10px;">
                                        <div style="background: rgba(255,255,255,0.1); padding: 10px; border-radius: 8px;">
                                            <i class="fas fa-calendar-day" style="color: var(--accent-color);"></i>
                                        </div>
                                        <div>
                                            <div style="font-weight: bold;">${v.date}</div>
                                            <small style="color: var(--text-muted);">${v.time}</small>
                                        </div>
                                    </div>
                                    <span class="status-badge ${statusClass}">${icon} ${v.status}</span>
                                </div>
                                <div style="border-top: 1px solid rgba(255,255,255,0.1); padding-top: 1rem; display: flex; gap: 10px;">
                                    ${v.status === 'pending' ?
                                `<button onclick="app.cancelVisit(${v.id})" class="btn" style="flex: 1; background: rgba(255,0,0,0.1); color: #ff6b6b; border: 1px solid rgba(255,0,0,0.2);"><i class="fas fa-times"></i> Cancel Request</button>`
                                : `<button disabled class="btn" style="flex: 1; opacity: 0.5;">Action Unavailable</button>`
                            }
                                </div>
                            </div>
                        `;
                        visitsGrid.appendChild(card);
                    }
                } else {
                    // Render Table Row for Admin/Agent
                    const row = `
                        <tr>
                            <td><i class="fas fa-home data-cell-icon"></i> ${v.property_title}</td>
                            <td>
                                <div><i class="fas fa-user-circle data-cell-icon"></i> ${v.visitor_name}</div>
                                <small style="color: grey">${v.visitor_email}</small>
                            </td>
                            <td><i class="fas fa-calendar-alt data-cell-icon"></i> ${v.date} <br> <small>${v.time}</small></td>
                            <td><span class="status-badge ${statusClass}">${icon} ${v.status}</span></td>
                            <td>
                                ${(user.role === 'agent' || user.role === 'admin') && v.status === 'pending' ? `
                                    <button onclick="app.updateVisitStatus(${v.id}, 'confirmed')" class="btn primary" style="padding: 5px 10px; font-size: 0.8rem;">Accept</button>
                                    <button onclick="app.updateVisitStatus(${v.id}, 'rejected')" class="btn" style="padding: 5px 10px; font-size: 0.8rem; background: rgba(255,0,0,0.2); border:none;">Reject</button>
                                ` : '-'}
                            </td>
                        </tr>
                    `;
                    if (allTable) allTable.innerHTML += row;
                }

                // Row for Recent (Top 5) - Only for non-visitors normally, but logic here populates it anyway. 
                // Since visitors hide the overview tab where this table lives, it doesn't matter much, but clean logic is better.
                if (recentTable && user.role !== 'visitor' && index < 5) {
                    recentTable.innerHTML += `
                        <tr>
                            <td><i class="fas fa-home data-cell-icon"></i> ${v.property_title}</td>
                            <td>${v.visitor_name}</td>
                            <td>${v.date}</td>
                            <td><span class="status-badge ${statusClass}">${icon} ${v.status}</span></td>
                        </tr>
                    `;
                }
            });

        } catch (err) { console.error(err); }
    },

    loadDashboardListings: async () => {
        try {
            const user = app.getUser();
            const queryUrl = user.role === 'admin' ? `${API_URL}/properties` : `${API_URL}/properties?agent_id=${user.id}`;
            const res = await fetch(queryUrl);
            if (res.status === 401 || res.status === 403) return app.logout();
            const properties = await res.json();
            const grid = document.getElementById('dashboard-listings-grid');
            grid.innerHTML = '';

            properties.forEach(prop => {
                grid.innerHTML += `
                    <div class="card glass">
                        <img src="${prop.image_url || 'https://via.placeholder.com/300'}" style="width:100%; height:150px; object-fit:cover;">
                        <div style="padding: 1rem;">
                            <h4>${prop.title}</h4>
                            <p style="color: var(--accent-color); font-weight:bold;">$${prop.price.toLocaleString()}</p>
                            <div style="margin-top: 10px; display: flex; gap: 10px;">
                                <button class="btn" onclick="app.editProperty(${prop.id})" style="flex:1; padding: 5px;">Edit</button>
                                <button class="btn" onclick="app.deleteProperty(${prop.id})" style="flex:1; padding: 5px; background: rgba(255,0,0,0.2); border:none; color:#ff6b6b; border: 1px solid rgba(255,0,0,0.3);">Delete</button>
                            </div>
                        </div>
                    </div>
                `;
            });
        } catch (err) { }
    },

    handleDashAddProperty: async (e) => {
        e.preventDefault();
        const token = sessionStorage.getItem('token');
        const form = document.getElementById('dash-add-prop-form');
        const isEdit = form.getAttribute('data-action') === 'edit';
        const propId = form.getAttribute('data-id');

        const payload = {
            title: document.getElementById('d-title').value,
            price: document.getElementById('d-price').value,
            location: document.getElementById('d-location').value,
            type: document.getElementById('d-type').value,
            image_url: document.getElementById('d-image').value,
            description: document.getElementById('d-desc').value,
            bedrooms: document.getElementById('d-beds').value,
            bathrooms: document.getElementById('d-baths').value,
            area: document.getElementById('d-area').value
        };

        const url = isEdit ? `${API_URL}/properties/${propId}` : `${API_URL}/properties`;
        const method = isEdit ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method: method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                alert(isEdit ? 'Property Updated Successfully!' : 'Property Published Successfully!');
                document.getElementById('add-prop-modal').style.display = 'none';
                form.reset();
                form.removeAttribute('data-action');
                form.removeAttribute('data-id');
                // Reset button text or title if we changed it (we should probably change them in editProperty too)
                document.querySelector('#add-prop-modal h2').textContent = 'Add New Property';
                document.querySelector('#add-prop-modal button[type="submit"]').textContent = 'Publish Listing';

                app.loadDashboardListings();
                app.loadDashboardStats(); // Refresh stats too
            } else {
                const data = await res.json();
                alert(data.error);
            }
        } catch (err) { console.error(err); }
    },

    // --- Map & Location Service ---
    openMap: (locationStr) => {
        const modal = document.getElementById('map-modal');
        if (!modal) return;
        modal.style.display = 'flex';

        // Leaflet Init (Lazy load)
        if (!app.map) {
            app.map = L.map('leaflet-map').setView([34.0522, -118.2437], 13); // Default LA
            L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                attribution: '&copy; OpenStreetMap &copy; CartoDB',
                subdomains: 'abcd',
                maxZoom: 19
            }).addTo(app.map);
        }

        // Mock Geocoding (Random offset for "Futuristic City" feel)
        // In real app, we'd use a geocoding API
        const lat = 34.0522 + (Math.random() - 0.5) * 0.1;
        const lng = -118.2437 + (Math.random() - 0.5) * 0.1;

        // Add futuristic marker
        const customIcon = L.divIcon({
            className: 'custom-div-icon',
            html: "<div style='background-color:#00f2ff; width:12px; height:12px; border-radius:50%; box-shadow:0 0 10px #00f2ff;'></div>",
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });

        // Clear previous markers
        if (app.currentMarker) app.map.removeLayer(app.currentMarker);

        app.currentMarker = L.marker([lat, lng], { icon: customIcon }).addTo(app.map)
            .bindPopup(`<b style="color:#000">${locationStr}</b><br>Future City Sector`)
            .openPopup();

        app.map.invalidateSize();
        app.map.flyTo([lat, lng], 14, { duration: 2 });
    },

    closeMap: () => {
        document.getElementById('map-modal').style.display = 'none';
        // Cleanup if needed
    },

    // --- Analytics Engine (Real Data) ---
    // --- Analytics Engine (Real Animated Data) ---
    renderChart: (stats) => {
        const canvas = document.getElementById('analytics-chart');
        if (!canvas) return;

        // Resize
        const rect = canvas.parentNode.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;

        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;
        const padding = 40;

        // Data: [{date, count}, ...]
        const data = stats.chartData || [];
        if (data.length === 0) return;

        const maxVal = Math.max(...data.map(d => d.count), 5); // Minimum scale 5

        // Helpers
        const getX = (i) => padding + (i * ((W - padding * 2) / (data.length - 1)));
        const getY = (val) => H - padding - ((val / maxVal) * (H - padding * 2));

        // Animation State
        let progress = 0; // 0 to 1 for line draw
        let scanOffset = 0; // For scanning effect

        const animate = () => {
            ctx.clearRect(0, 0, W, H);

            // 1. Grid (Static)
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(255,255,255,0.05)';
            ctx.lineWidth = 1;
            for (let i = 0; i <= 5; i++) {
                const y = H - padding - (i * (H - padding * 2) / 5);
                ctx.moveTo(padding, y);
                ctx.lineTo(W - padding, y);
                ctx.fillStyle = 'rgba(255,255,255,0.3)';
                ctx.font = '10px Inter';
                ctx.fillText(Math.round(i * maxVal / 5), 10, y + 3);
            }
            ctx.stroke();

            // 2. Line Chart (Progressive Draw)
            if (progress < 1) progress += 0.02;
            const pointsToDraw = data.length * progress;

            ctx.beginPath();
            ctx.strokeStyle = '#00f2ff';
            ctx.lineWidth = 3;
            ctx.shadowColor = '#00f2ff';
            ctx.shadowBlur = 15;

            ctx.moveTo(getX(0), getY(data[0].count));

            for (let i = 0; i < data.length - 1; i++) {
                if (i + 1 > pointsToDraw) break; // Stop if not yet reached
                ctx.lineTo(getX(i + 1), getY(data[i + 1].count));
            }

            // Handle partial segment drawing for smoothness
            const idx = Math.floor(pointsToDraw);
            if (idx < data.length - 1) {
                const pct = pointsToDraw - idx;
                const x1 = getX(idx), y1 = getY(data[idx].count);
                const x2 = getX(idx + 1), y2 = getY(data[idx + 1].count);
                ctx.lineTo(x1 + (x2 - x1) * pct, y1 + (y2 - y1) * pct);
            }

            ctx.stroke();
            ctx.shadowBlur = 0;

            // 3. Area Fill (Follows line)
            if (progress > 0.1) {
                const lastDrawnX = (idx < data.length - 1) ?
                    (getX(idx) + (getX(idx + 1) - getX(idx)) * (pointsToDraw - idx)) : getX(data.length - 1);

                ctx.lineTo(lastDrawnX, H - padding);
                ctx.lineTo(getX(0), H - padding);
                ctx.closePath();
                const grad = ctx.createLinearGradient(0, 0, 0, H);
                grad.addColorStop(0, 'rgba(0, 242, 255, 0.4)');
                grad.addColorStop(1, 'rgba(0, 242, 255, 0)');
                ctx.fillStyle = grad;
                ctx.fill();
            }

            // 4. Points (Pop in)
            data.forEach((d, i) => {
                if (i > pointsToDraw) return;
                const x = getX(i);
                const y = getY(d.count);

                // Pulse effect
                const pulse = Math.sin(Date.now() / 200) * 2;

                // Outer Glow
                ctx.beginPath();
                ctx.fillStyle = `rgba(0, 242, 255, ${0.3 + (pulse / 20)})`;
                ctx.arc(x, y, 6 + pulse, 0, Math.PI * 2);
                ctx.fill();

                // Inner Dot
                ctx.beginPath();
                ctx.fillStyle = '#fff';
                ctx.arc(x, y, 3, 0, Math.PI * 2);
                ctx.fill();

                // Date Label
                ctx.fillStyle = 'rgba(255,255,255,0.7)';
                ctx.font = '11px Inter';
                ctx.fillText(d.date.slice(5), x - 15, H - 10);
            });

            // 5. Scanner / Active Line (Future Tech Feel)
            scanOffset += 2;
            if (scanOffset > W) scanOffset = 0;

            ctx.beginPath();
            ctx.strokeStyle = 'rgba(0, 242, 255, 0.1)';
            ctx.lineWidth = 2;
            ctx.moveTo(scanOffset, 0);
            ctx.lineTo(scanOffset, H);
            ctx.stroke();

            app.chartFrameId = requestAnimationFrame(animate);
        };

        // Stop any previous animation
        if (app.chartFrameId) cancelAnimationFrame(app.chartFrameId);

        animate();
    },

    editProperty: async (id) => {
        const token = sessionStorage.getItem('token');
        try {
            const res = await fetch(`${API_URL}/properties/${id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const prop = await res.json();

                // Populate Form
                document.getElementById('d-title').value = prop.title;
                document.getElementById('d-price').value = prop.price;
                document.getElementById('d-location').value = prop.location;
                document.getElementById('d-type').value = prop.type;
                document.getElementById('d-image').value = prop.image_url;
                document.getElementById('d-desc').value = prop.description;
                document.getElementById('d-beds').value = prop.bedrooms;
                document.getElementById('d-baths').value = prop.bathrooms;
                document.getElementById('d-area').value = prop.area;

                // Set Edit State
                const form = document.getElementById('dash-add-prop-form');
                form.setAttribute('data-action', 'edit');
                form.setAttribute('data-id', prop.id);

                // Update UI text
                document.querySelector('#add-prop-modal h2').textContent = 'Edit Property';
                document.querySelector('#add-prop-modal button[type="submit"]').textContent = 'Update Listing';

                // Show Modal
                document.getElementById('add-prop-modal').style.display = 'flex';
            }
        } catch (e) { console.error(e); }
    },




    // --- Animation Engine ---
    animateNumbers: (elementId, endValue, duration = 1500) => {
        const el = document.getElementById(elementId);
        if (!el) return;
        const startValue = parseInt(el.textContent) || 0; // Start from current
        const range = endValue - startValue;
        const startTime = new Date().getTime();

        const timer = setInterval(() => {
            const now = new Date().getTime();
            const step = Math.min(1, (now - startTime) / duration);
            // Ease out cubic
            const ease = 1 - Math.pow(1 - step, 3);

            el.textContent = Math.floor(startValue + range * ease);
            if (step >= 1) clearInterval(timer);
        }, 20);
    },

    // --- Delete Property (Agent/Admin) ---
    deleteProperty: async (id) => {
        if (!confirm('Are you sure you want to delete this property? This action is irreversible.')) return;

        const token = sessionStorage.getItem('token');
        try {
            const res = await fetch(`${API_URL}/properties/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok) {
                alert(data.message);
                // Dynamically reload list if on dashboard
                if (typeof app.loadDashboardListings === 'function') {
                    app.loadDashboardListings();
                    app.loadDashboardStats();
                } else {
                    window.location.reload();
                }
            } else {
                alert(data.error);
            }
        } catch (err) { console.error(err); }
    },



    // --- Interaction Buttons ---
    scrollToProperties: () => {
        const sect = document.getElementById('properties');
        if (sect) sect.scrollIntoView({ behavior: 'smooth' });
    },

    initScrollAnimations: () => {
        // Wire up "View Properties" button in Hero
        const heroBtn = document.querySelector('.hero-content .btn.primary');
        if (heroBtn) {
            heroBtn.onclick = (e) => {
                e.preventDefault();
                app.scrollToProperties();
            };
        }

        // Ensure Font Awesome icons are loaded
        const fa = document.querySelector('link[href*="font-awesome"]');
        if (!fa) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
            document.head.appendChild(link);
        }

        const nav = document.getElementById('navbar');
        if (nav) {
            window.addEventListener('scroll', () => {
                if (window.scrollY > 50) nav.classList.add('scrolled');
                else nav.classList.remove('scrolled');
            });
        }

        // Intersection Observer for Scroll Animations
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        }, { threshold: 0.1 });

        document.querySelectorAll('.animate-on-scroll').forEach(el => observer.observe(el));

        // Animatable Sections
        const heroContent = document.querySelector('.hero-content');
        if (heroContent) {
            heroContent.classList.add('animate-on-scroll');
            observer.observe(heroContent);
        }

        // Contact Form Logic
        const contactForm = document.getElementById('contact-form');
        if (contactForm) {
            contactForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const btn = contactForm.querySelector('button');
                const originalText = btn.textContent;

                btn.textContent = 'Sending...';
                btn.disabled = true;

                // Simulate Network Delay
                setTimeout(() => {
                    btn.textContent = 'Message Sent!';
                    btn.style.background = '#00ff88';
                    btn.style.color = '#000';
                    contactForm.reset();

                    setTimeout(() => {
                        btn.textContent = originalText;
                        btn.style.background = '';
                        btn.style.color = '';
                        btn.disabled = false;
                    }, 3000);
                }, 1500);
            });
        }

        app.initChat();
    },

    // Extracted render logic for reusability
    renderProperties: (properties) => {
        const grid = document.getElementById('properties-grid');
        if (!grid) return;
        grid.innerHTML = '';
        if (properties.length === 0) {
            grid.innerHTML = '<p style="text-align:center; width:100%;">No matches found in this sector.</p>';
            return;
        }

        properties.forEach(prop => {
            const cardWrapper = document.createElement('div');
            cardWrapper.className = 'card-wrapper animate-on-scroll'; // Add animation class
            const card = document.createElement('div');
            card.className = 'card glass';
            card.addEventListener('mousemove', app.handleTilt);
            card.addEventListener('mouseleave', app.resetTilt);

            card.innerHTML = `
                <div class="card-img-wrapper">
                    <img src="${prop.image_url || 'https://via.placeholder.com/400'}" alt="${prop.title}" class="card-img">
                    <div class="card-badges">
                        <span class="badge type">${prop.type}</span>
                        <span class="badge status">For Sale</span>
                    </div>
                </div>
                <div class="card-body">
                    <h3 class="card-title">${prop.title}</h3>
                    <p class="card-price">$${prop.price.toLocaleString()}</p>
                    <div class="card-meta">
                        <span><i class="fas fa-bed"></i> ${prop.bedrooms || 3} Beds</span>
                        <span><i class="fas fa-bath"></i> ${prop.bathrooms || 2} Baths</span>
                        <span><i class="fas fa-ruler-combined"></i> ${prop.area || 2500} sqft</span>
                    </div>
                    <p onclick="app.openMap('${prop.location}')" style="color: var(--accent-color); margin-bottom: 1rem; cursor: pointer; display:inline-block; border-bottom:1px dashed var(--accent-color);">
                        <i class="fas fa-map-marked-alt"></i> ${prop.location}
                    </p>
                    <div style="display: flex; gap: 10px;">
                        <button onclick="app.bookVisit(${prop.id})" class="btn primary" style="flex: 1;">Visit</button>
                        <button onclick="app.openVR('${prop.title.replace(/'/g, "\\'")}', '${prop.image_url}')" class="btn" style="flex: 1;"><i class="fas fa-vr-cardboard"></i> View 360°</button>
                    </div>
                </div>
            `;
            cardWrapper.appendChild(card);
            grid.appendChild(cardWrapper);
        });

        // Re-observe new elements
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add('visible'); });
        }, { threshold: 0.1 });
        document.querySelectorAll('.animate-on-scroll').forEach(el => observer.observe(el));
    },

    loadProperties: async (query = '', type = 'all') => {
        try {
            let url = `${API_URL}/properties`;
            // If we had a real backend search, we'd pass query params: ?q=${query}&type=${type}
            // For now, let's fetch all and filter client-side or assume backend support if added.
            // Let's assume we want to support basic filtering here since backend is simple sqlite.

            const res = await fetch(url);
            let properties = await res.json();

            // Client-side filtering for demo (or backend if updated)
            if (query || type !== 'all') {
                properties = properties.filter(p => {
                    const matchQuery = !query || p.title.toLowerCase().includes(query.toLowerCase()) ||
                        p.location.toLowerCase().includes(query.toLowerCase());
                    const matchType = type === 'all' || p.type.toLowerCase() === type.toLowerCase();
                    return matchQuery && matchType;
                });
            }

            app.renderProperties(properties);
        } catch (err) { console.error(err); }
    },

    // --- Visits (Booking) ---
    bookVisit: async (propertyId) => {
        const user = app.getUser();
        if (!user) {
            alert('Please login to schedule a visit.');
            window.location.href = 'login.html';
            return;
        }
        const date = prompt('Enter date (YYYY-MM-DD):');
        if (!date) return;
        const time = prompt('Enter time (HH:MM):');
        if (!time) return;

        const token = localStorage.getItem('token');
        try {
            const res = await fetch(`${API_URL}/visits`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ property_id: propertyId, date, time })
            });
            if (res.ok) {
                alert('Visit Scheduled!');
            }
        } catch (err) { console.error(err); }
    },

    updateVisitStatus: async (id, status) => {
        const token = localStorage.getItem('token');
        await fetch(`${API_URL}/visits/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status })
        });
        // Reload dashboard visits if on dashboard
        if (window.location.pathname.includes('dashboard')) {
            app.loadDashboardVisits();
            app.loadDashboardStats();
        } else {
            window.location.reload();
        }
    },

    // --- Interactive Features ---
    toggleChat: () => {
        const win = document.getElementById('chat-window');
        if (win) win.classList.toggle('open');
    },

    initChat: () => {
        const toggle = document.getElementById('chat-toggle');
        if (toggle) toggle.addEventListener('click', app.toggleChat);

        const form = document.getElementById('chat-form');
        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const input = document.getElementById('chat-input-field');
                const msg = input.value.trim();
                if (!msg) return;

                app.addMessage(msg, 'user');
                input.value = '';
                setTimeout(() => {
                    const botMsg = `<span><i class="fas fa-robot"></i></span> Thank you. Your inquiry has been logged (Ticket #7729). A certified agent will analyze your requirements and contact you shortly.`;
                    app.addMessage(botMsg, 'bot');
                }, 800);
            });
        }
    },

    addMessage: (text, sender) => {
        const container = document.getElementById('chat-messages');
        if (!container) return;
        const d = document.createElement('div');
        d.className = `msg ${sender}`;
        d.innerHTML = text; // Changed to innerHTML to support icons
        container.appendChild(d);
        container.scrollTop = container.scrollHeight;
    },

    handleTilt: (e) => {
        const card = e.currentTarget;
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const rotateX = ((y - centerY) / centerY) * -10;
        const rotateY = ((x - centerX) / centerX) * 10;
        card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    },

    resetTilt: (e) => {
        const card = e.currentTarget;
        card.style.transform = 'perspective(1000px) rotateX(0) rotateY(0)';
    },

    cancelVisit: async (id) => {
        if (!confirm('Are you sure you want to cancel this visit?')) return;
        const token = localStorage.getItem('token');
        // Re-using delete endpoint logic but we likely need to just update status to 'cancelled' or delete.
        // Assuming deletion for cancellation as per basic CRUD requirement or update status.
        // Let's assume we can DELETE self-scheduled visits or set status to cancelled.
        // Option 1: DELETE (simplest CRUD)
        await fetch(`${API_URL}/visits/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        // Reload dashboard visits
        if (typeof app.loadDashboardVisits === 'function') {
            app.loadDashboardVisits();
        } else {
            window.location.reload();
        }
    },

    openVR: (title, imgUrl) => {
        const modal = document.getElementById('vr-modal');
        if (!modal) return;
        document.getElementById('vr-title').textContent = title;
        document.getElementById('vr-image').src = imgUrl || 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?q=80&w=1000';
        modal.style.display = 'flex';
    },

    initDashMobileMenu: () => {
        const btn = document.getElementById('dash-mobile-toggle');
        const sidebar = document.querySelector('.sidebar');

        if (btn && sidebar) {
            btn.addEventListener('click', () => {
                sidebar.classList.toggle('mobile-open');

                if (sidebar.classList.contains('mobile-open')) {
                    const closeHandler = (e) => {
                        if (!sidebar.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
                            sidebar.classList.remove('mobile-open');
                            document.removeEventListener('click', closeHandler);
                        }
                    };
                    setTimeout(() => document.addEventListener('click', closeHandler), 100);
                }
            });
        }
    },

    initMobileMenu: () => {
        const hamburger = document.getElementById('hamburger-btn');
        const navLinks = document.querySelector('.nav-links');

        if (hamburger && navLinks) {
            hamburger.addEventListener('click', () => {
                navLinks.classList.toggle('nav-active');
            });

            // Close menu when clicking a link
            document.querySelectorAll('.nav-links a').forEach(link => {
                link.addEventListener('click', () => {
                    navLinks.classList.remove('nav-active');
                });
            });
        }
    },

    // --- New Features (Notifications, Settings, Reports) ---

    // --- Notifications ---
    loadNotifications: async () => {
        const token = sessionStorage.getItem('token');
        try {
            const res = await fetch(`${API_URL}/notifications`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401 || res.status === 403) return app.logout();
            if (!res.ok) return;
            const notifs = await res.json();

            // Check unread count
            const unreadCount = notifs.filter(n => n.is_read === 0).length;
            const dot = document.querySelector('.notification-dot');
            if (dot) {
                dot.style.display = unreadCount > 0 ? 'block' : 'none';
                dot.textContent = unreadCount > 9 ? '9+' : unreadCount;
                dot.style.fontSize = '0.7rem';
                dot.style.display = 'flex';
                dot.style.alignItems = 'center';
                dot.style.justifyContent = 'center';
            }

            // Render list
            const list = document.querySelector('.notif-list');
            if (!list) return;

            if (notifs.length === 0) {
                list.innerHTML = '<div style="padding:15px; text-align:center; color:grey;">No new notifications</div>';
                return;
            }

            list.innerHTML = notifs.map(n => `
                <div class="notif-item ${n.is_read ? '' : 'unread'}" style="${n.is_read ? 'opacity:0.6;' : 'background:rgba(255,255,255,0.08);'}">
                    <div class="notif-icon"><i class="fas fa-${app.getNotifIcon(n.type)}"></i></div>
                    <div class="notif-content">
                        <h4>${n.title}</h4>
                        <p>${n.message}</p>
                        <small style="font-size:0.6rem; color:#888;">${new Date(n.created_at).toLocaleString()}</small>
                    </div>
                </div>
            `).join('');

        } catch (e) { console.error(e); }
    },

    getNotifIcon: (type) => {
        switch (type) {
            case 'success': return 'check-circle';
            case 'warning': return 'exclamation-triangle';
            case 'error': return 'times-circle';
            default: return 'info-circle';
        }
    },

    toggleNotifications: () => {
        const dropdown = document.getElementById('notification-dropdown');
        if (dropdown) {
            dropdown.classList.toggle('active');
            if (dropdown.classList.contains('active')) {
                app.loadNotifications();
            }
        }
    },

    markNotificationsRead: async () => {
        const token = sessionStorage.getItem('token');
        try {
            await fetch(`${API_URL}/notifications/read-all`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            app.loadNotifications();
        } catch (e) { console.error(e); }
    },

    openSettings: () => {
        alert("System Settings Module initializing... (Feature locked in Demo)");
    },

    generateReport: () => {
        // Futuristic Report Generation Simulation
        const btn = document.querySelector('.action-card[onclick="app.generateReport()"]');
        if (!btn) return;

        const originalContent = btn.innerHTML;
        btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i><span>Generating...</span>`;
        btn.style.pointerEvents = 'none';

        // Add a progress bar overlay if not exists (or just simulate delay)
        setTimeout(() => {
            btn.innerHTML = `<i class="fas fa-check" style="color:#00ff88"></i><span>Complete</span>`;
            setTimeout(() => {
                alert("Holographic Analytics Report has been generated and sent to your secure vault.");
                btn.innerHTML = originalContent;
                btn.style.pointerEvents = 'all';
            }, 500);
        }, 2000);
    },

    // --- Custom Dropdown Logic ---
    initCustomDropdown: () => {
        const dropdown = document.getElementById('custom-type-dropdown');
        if (!dropdown) return;

        const trigger = dropdown.querySelector('.dropdown-trigger');
        const optionsContainer = dropdown.querySelector('.dropdown-options');
        const options = dropdown.querySelectorAll('.dropdown-option');
        const hiddenInput = document.getElementById('type-select');
        const triggerText = document.getElementById('dropdown-text');

        // Toggle Open/Close
        trigger.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent document click from immediately closing
            trigger.classList.toggle('active');
            optionsContainer.classList.toggle('show');
        });

        // Option Selection
        options.forEach(option => {
            option.addEventListener('click', () => {
                const value = option.getAttribute('data-value');
                const text = option.textContent;

                // Update UI or Input
                hiddenInput.value = value;
                triggerText.textContent = text; // Optional: change trigger text to selection

                // Close dropdown
                trigger.classList.remove('active');
                optionsContainer.classList.remove('show');
            });
        });

        // Close when clicking outside
        document.addEventListener('click', (e) => {
            if (!dropdown.contains(e.target)) {
                trigger.classList.remove('active');
                optionsContainer.classList.remove('show');
            }
        });
    },

    initSearch: () => {
        const form = document.getElementById('search-form');
        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const query = document.getElementById('search-input').value;
                const type = document.getElementById('type-select').value;

                // Scroll to properties
                app.scrollToProperties();

                // Show loading state momentarily
                const grid = document.getElementById('properties-grid');
                if (grid) grid.innerHTML = '<div style="width:100%; text-align:center; padding:2rem;"><i class="fas fa-circle-notch fa-spin" style="font-size:2rem; color:var(--accent-color);"></i><p>Scanning Sector...</p></div>';

                // Simulate "scanning" delay for effect
                setTimeout(() => {
                    app.loadProperties(query, type);
                }, 800);
            });
        }
    }
};

window.app = app;

// Init based on page
document.addEventListener('DOMContentLoaded', () => {
    app.checkAuth();
    if (window.location.pathname.includes('dashboard')) {
        app.initDashboard();
    } else {
        app.initScrollAnimations();
        app.initCustomDropdown(); // New
        app.initSearch();         // New
        app.loadProperties();
    }
});
