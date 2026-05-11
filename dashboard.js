// dashboard.js - Complete Working Version

import { auth, db } from './firebase-config.js';
import { 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
    collection, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    doc, 
    query, 
    orderBy, 
    onSnapshot,
    getDocs,
    writeBatch,
    getDoc,
    setDoc
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

class FirebaseTaskManager {
    constructor() {
        this.tasks = [];
        this.currentFilter = "all";
        this.currentSort = "date-desc";
        this.searchQuery = "";
        this.isDarkMode = false;
        this.currentUser = null;
        this.unsubscribe = null;
        this.currentEditingTaskId = null;
        this.currentProgressTaskId = null;
        this.init();
    }

    async init() {
        this.bindElements();
        this.setupEventListeners();
        this.setupKeyboardShortcuts();
        this.loadTheme();
        this.renderCurrentDate();
        this.updateProductivityTip();
        this.setupProgressModal();
        
        onAuthStateChanged(auth, async (user) => {
            if (!user) {
                window.location.href = "index.html";
                return;
            }
            this.currentUser = user;
            this.updateUserGreeting(user);
            await this.loadUserProfile(user.uid);
            this.loadTasksFromFirestore(user.uid);
            this.setupRealtimeSync(user.uid);
        });
    }

    bindElements() {
        this.addBtn = document.getElementById("addTaskBtn");
        this.taskTitleInput = document.getElementById("taskTitle");
        this.taskDescInput = document.getElementById("taskDesc");
        this.taskPrioritySelect = document.getElementById("taskPriority");
        this.taskDueDate = document.getElementById("taskDueDate");
        this.tasksContainer = document.getElementById("tasksList");
        this.clearCompletedBtn = document.getElementById("clearCompletedBtn");
        this.filterBtns = document.querySelectorAll(".filter-btn");
        this.searchInput = document.getElementById("searchTasks");
        this.sortSelect = document.getElementById("sortTasks");
        this.themeToggle = document.getElementById("themeToggle");
        this.logoutBtn = document.getElementById("logoutBtn");
        this.statPending = document.getElementById("stat-pending");
        this.statCompleted = document.getElementById("stat-completed");
        this.statTotal = document.getElementById("stat-total");
        this.progressBar = document.getElementById("progressBar");
        this.progressText = document.getElementById("progressText");
        this.taskCountSpan = document.getElementById("taskCount");
        this.syncStatus = document.getElementById("syncStatus");
    }

    // ========== PROFILE METHODS ==========
    async loadUserProfile(userId) {
        try {
            console.log("Loading profile for:", userId);
            
            const profileNameEl = document.getElementById("profileName");
            const profileEmailEl = document.getElementById("profileEmail");
            const profileJoinedEl = document.getElementById("profileJoined");
            const editNameInput = document.getElementById("editDisplayName");
            const editEmailInput = document.getElementById("editEmail");
            
            if (profileEmailEl && this.currentUser) {
                profileEmailEl.innerText = this.currentUser.email;
            }
            if (editEmailInput && this.currentUser) {
                editEmailInput.value = this.currentUser.email;
            }
            
            const userRef = doc(db, "users", userId);
            const userSnap = await getDoc(userRef);
            
            if (userSnap.exists()) {
                const userData = userSnap.data();
                if (profileNameEl) {
                    profileNameEl.innerText = userData.name || this.currentUser.email.split('@')[0];
                }
                if (editNameInput) {
                    editNameInput.value = userData.name || "";
                }
                if (profileJoinedEl && userData.createdAt) {
                    const joinedDate = new Date(userData.createdAt);
                    profileJoinedEl.innerText = `Joined: ${joinedDate.toLocaleDateString()}`;
                }
            } else {
                await setDoc(doc(db, "users", userId), {
                    name: this.currentUser.email.split('@')[0],
                    email: this.currentUser.email,
                    createdAt: new Date().toISOString()
                });
                if (profileNameEl) {
                    profileNameEl.innerText = this.currentUser.email.split('@')[0];
                }
                if (profileJoinedEl) {
                    profileJoinedEl.innerText = `Joined: ${new Date().toLocaleDateString()}`;
                }
            }
        } catch (error) {
            console.error("Error loading profile:", error);
            const profileNameEl = document.getElementById("profileName");
            if (profileNameEl && this.currentUser) {
                profileNameEl.innerText = this.currentUser.email.split('@')[0];
            }
        }
    }

    async updateUserProfile(userId, displayName) {
        try {
            const userRef = doc(db, "users", userId);
            await updateDoc(userRef, {
                name: displayName,
                updatedAt: new Date().toISOString()
            });
            const profileNameEl = document.getElementById("profileName");
            if (profileNameEl) profileNameEl.innerText = displayName;
            this.showNotification("Profile updated successfully!", "success");
        } catch (error) {
            console.error("Error updating profile:", error);
            this.showNotification("Failed to update profile", "error");
        }
    }

    setupProfileModal() {
        const modal = document.getElementById("profileModal");
        const editBtn = document.getElementById("editProfileBtn");
        const closeBtn = document.querySelector(".close-modal");
        const cancelBtn = document.getElementById("cancelModalBtn");
        const saveBtn = document.getElementById("saveProfileBtn");
        
        if (!editBtn) return;
        
        editBtn.addEventListener("click", () => {
            if (modal) {
                modal.classList.add("show");
                const currentName = document.getElementById("profileName")?.innerText || "";
                const editInput = document.getElementById("editDisplayName");
                if (editInput) editInput.value = currentName;
            }
        });
        
        const closeModal = () => {
            if (modal) modal.classList.remove("show");
        };
        
        if (closeBtn) closeBtn.addEventListener("click", closeModal);
        if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
        
        if (saveBtn) {
            saveBtn.addEventListener("click", async () => {
                const newName = document.getElementById("editDisplayName").value.trim();
                if (newName && this.currentUser) {
                    await this.updateUserProfile(this.currentUser.uid, newName);
                    closeModal();
                }
            });
        }
        
        window.addEventListener("click", (e) => {
            if (e.target === modal) closeModal();
        });
    }

    // ========== EDIT TASK MODAL METHODS ==========
    setupEditTaskModal() {
        const modal = document.getElementById("editTaskModal");
        const closeBtn = document.querySelector(".close-edit-modal");
        const cancelBtn = document.getElementById("cancelEditModalBtn");
        const saveBtn = document.getElementById("saveEditTaskBtn");
        
        if (!modal) {
            console.log("Edit task modal not found");
            return;
        }
        
        const closeModal = () => {
            modal.classList.remove("show");
            this.currentEditingTaskId = null;
        };
        
        if (closeBtn) closeBtn.addEventListener("click", closeModal);
        if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
        
        if (saveBtn) {
            saveBtn.addEventListener("click", async () => {
                if (!this.currentEditingTaskId) {
                    this.showNotification("No task selected", "error");
                    return;
                }
                
                const newTitle = document.getElementById("editTaskTitle").value.trim();
                if (!newTitle) {
                    this.showNotification("Title is required", "error");
                    return;
                }
                
                const updates = {
                    title: newTitle,
                    description: document.getElementById("editTaskDesc").value.trim(),
                    priority: document.getElementById("editTaskPriority").value,
                    dueDate: document.getElementById("editTaskDueDate").value || null,
                    updatedAt: new Date().toISOString()
                };
                
                try {
                    const taskRef = doc(db, "users", this.currentUser.uid, "tasks", this.currentEditingTaskId);
                    await updateDoc(taskRef, updates);
                    this.showNotification("Task updated successfully!", "success");
                    closeModal();
                } catch (error) {
                    console.error("Error updating task:", error);
                    this.showNotification("Failed to update task", "error");
                }
            });
        }
        
        window.addEventListener("click", (e) => {
            if (e.target === modal) closeModal();
        });
    }
    
    // ========== PROGRESS MODAL METHODS ==========

showProgressModal(taskId) {
    const task = this.tasks.find(t => t.id == taskId);
    if (!task) return;
    
    this.currentProgressTaskId = taskId;
    
    // Set task name
    document.getElementById("progressTaskName").innerText = task.title;
    
    // Set current progress
    const currentProgress = task.progress || 0;
    const slider = document.getElementById("progressSlider");
    const numberInput = document.getElementById("progressNumber");
    const previewPercent = document.getElementById("previewPercent");
    const previewBar = document.getElementById("previewBar");
    
    slider.value = currentProgress;
    numberInput.value = currentProgress;
    previewPercent.innerText = currentProgress + "%";
    previewBar.style.width = currentProgress + "%";
    
    // Clear note
    document.getElementById("progressNote").value = "";
    
    // Show modal
    const modal = document.getElementById("progressModal");
    if (modal) modal.classList.add("show");
    
    // Setup slider event
    const updatePreview = () => {
        const value = parseInt(slider.value);
        numberInput.value = value;
        previewPercent.innerText = value + "%";
        previewBar.style.width = value + "%";
    };
    
    slider.oninput = updatePreview;
    numberInput.oninput = () => {
        let value = parseInt(numberInput.value);
        if (isNaN(value)) value = 0;
        if (value > 100) value = 100;
        if (value < 0) value = 0;
        slider.value = value;
        previewPercent.innerText = value + "%";
        previewBar.style.width = value + "%";
    };
}

setupProgressModal() {
    const modal = document.getElementById("progressModal");
    const closeBtn = document.querySelector(".close-progress-modal");
    const cancelBtn = document.getElementById("cancelProgressBtn");
    const saveBtn = document.getElementById("saveProgressBtn");
    
    const closeModal = () => {
        if (modal) modal.classList.remove("show");
        this.currentProgressTaskId = null;
    };
    
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
    
    if (saveBtn) {
        saveBtn.addEventListener("click", async () => {
            if (!this.currentProgressTaskId) return;
            
            const newProgress = parseInt(document.getElementById("progressSlider").value);
            const note = document.getElementById("progressNote").value.trim();
            const task = this.tasks.find(t => t.id == this.currentProgressTaskId);
            const currentProgress = task?.progress || 0;
            
            await this.updateTaskProgressWithNote(this.currentProgressTaskId, currentProgress, newProgress, note);
            closeModal();
        });
    }
    
    window.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
    });
}

    updateUserGreeting(user) {
        const greetingEl = document.getElementById("userGreeting");
        if (greetingEl) {
            const name = user.email.split('@')[0];
            greetingEl.innerHTML = `<i class="fas fa-user-check"></i> Welcome, ${name}`;
        }
    }

    setupRealtimeSync(userId) {
        const q = query(collection(db, "users", userId, "tasks"), orderBy("createdAt", "desc"));
        
        this.unsubscribe = onSnapshot(q, (snapshot) => {
            this.tasks = [];
            snapshot.forEach(doc => {
                this.tasks.push({ id: doc.id, ...doc.data() });
            });
            this.updateStats();
            this.renderTasks();
            this.updateSyncStatus(true);
        }, (error) => {
            console.error("Realtime error:", error);
            this.updateSyncStatus(false);
        });
    }

    async loadTasksFromFirestore(userId) {
        try {
            const q = query(collection(db, "users", userId, "tasks"), orderBy("createdAt", "desc"));
            const querySnapshot = await getDocs(q);
            this.tasks = [];
            querySnapshot.forEach(doc => {
                this.tasks.push({ id: doc.id, ...doc.data() });
            });
            this.updateStats();
            this.renderTasks();
            this.updateSyncStatus(true);
        } catch (error) {
            console.error("Error loading tasks:", error);
            this.updateSyncStatus(false);
        }
    }

    updateSyncStatus(success) {
        if (!this.syncStatus) return;
        if (success) {
            this.syncStatus.innerHTML = '<i class="fas fa-cloud-upload-alt"></i> Synced';
        } else {
            this.syncStatus.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Offline';
        }
    }

    setupEventListeners() {
        if (this.addBtn) this.addBtn.addEventListener("click", () => this.addTask());
        if (this.clearCompletedBtn) this.clearCompletedBtn.addEventListener("click", () => this.clearCompletedTasks());
        if (this.logoutBtn) this.logoutBtn.addEventListener("click", () => this.logout());
        
        this.setupProfileModal();
        this.setupEditTaskModal();
        
        if (this.filterBtns) {
            this.filterBtns.forEach(btn => {
                btn.addEventListener("click", () => {
                    this.setActiveFilter(btn.dataset.filter);
                    this.renderTasks();
                });
            });
        }
        
        if (this.searchInput) {
            this.searchInput.addEventListener("input", (e) => {
                this.searchQuery = e.target.value.toLowerCase();
                this.renderTasks();
            });
        }
        
        if (this.sortSelect) {
            this.sortSelect.addEventListener("change", (e) => {
                this.currentSort = e.target.value;
                this.renderTasks();
            });
        }
        
        if (this.themeToggle) this.themeToggle.addEventListener("click", () => this.toggleTheme());
        if (this.taskTitleInput) {
            this.taskTitleInput.addEventListener("keypress", (e) => {
                if (e.key === "Enter") this.addTask();
            });
        }
        
        if (this.taskDueDate) {
            this.taskDueDate.value = new Date().toISOString().split('T')[0];
        }
    }

    setupKeyboardShortcuts() {
        document.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
                e.preventDefault();
                this.taskTitleInput?.focus();
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
                e.preventDefault();
                this.searchInput?.focus();
            }
            if (e.key === 'Delete' && e.target === document.body) {
                this.clearCompletedTasks();
            }
        });
    }

    toggleTheme() {
    this.isDarkMode = !this.isDarkMode;
    if (this.isDarkMode) {
        document.body.classList.add("dark-mode");
        if (this.themeToggle) this.themeToggle.innerHTML = '<i class="fas fa-sun"></i> Light Mode';
        localStorage.setItem("taskflow_theme", "dark");
    } else {
        document.body.classList.remove("dark-mode");
        if (this.themeToggle) this.themeToggle.innerHTML = '<i class="fas fa-moon"></i> Dark Mode';
        localStorage.setItem("taskflow_theme", "light");
    }
}

    loadTheme() {
    const savedTheme = localStorage.getItem("taskflow_theme");
    // Default to light mode if nothing is saved
    if (savedTheme === "dark") {
        this.isDarkMode = true;
        document.body.classList.add("dark-mode");
        if (this.themeToggle) this.themeToggle.innerHTML = '<i class="fas fa-sun"></i> Light Mode';
    } else {
        // Default to light mode
        this.isDarkMode = false;
        document.body.classList.remove("dark-mode");
        if (this.themeToggle) this.themeToggle.innerHTML = '<i class="fas fa-moon"></i> Dark Mode';
        // Save light mode preference
        localStorage.setItem("taskflow_theme", "light");
    }
}

    async logout() {
        try {
            if (this.unsubscribe) this.unsubscribe();
            await signOut(auth);
            window.location.href = "index.html";
        } catch (error) {
            console.error("Logout error:", error);
            this.showNotification("Logout failed", "error");
        }
    }

    async addTask() {
    const title = this.taskTitleInput?.value.trim();
    if (!title) { this.showNotification("Please enter a task title", "error"); return; }
    
    const newTask = {
        title: title,
        description: this.taskDescInput?.value.trim() || "",
        priority: this.taskPrioritySelect?.value || "medium",
        completed: false,
        progress: 0,
        progressHistory: [],  // ← ADD THIS LINE
        dueDate: this.taskDueDate?.value || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    
    try {
        await addDoc(collection(db, "users", this.currentUser.uid, "tasks"), newTask);
        this.taskTitleInput.value = "";
        this.taskDescInput.value = "";
        if (this.taskDueDate) this.taskDueDate.value = new Date().toISOString().split('T')[0];
        this.showNotification("Task added!", "success");
    } catch (error) { this.showNotification("Failed to add task", "error"); }
}

    async toggleComplete(taskId, currentCompleted) {
    try {
        const task = this.tasks.find(t => t.id == taskId);
        const newCompletedState = !currentCompleted;
        
        // If marking as complete, set progress to 100%
        // If marking as incomplete, set progress to 0%
        const newProgress = newCompletedState ? 100 : 0;
        
        const updates = { 
            completed: newCompletedState, 
            progress: newProgress,
            updatedAt: new Date().toISOString() 
        };
        
        // Add progress record to history
        const progressRecord = {
            id: Date.now(),
            from: task.progress || 0,
            to: newProgress,
            note: newCompletedState ? "Task marked as complete" : "Task reopened",
            timestamp: new Date().toISOString()
        };
        
        const taskRef = doc(db, "users", this.currentUser.uid, "tasks", taskId);
        const taskDoc = await getDoc(taskRef);
        const existingHistory = taskDoc.exists() ? (taskDoc.data().progressHistory || []) : [];
        existingHistory.push(progressRecord);
        
        updates.progressHistory = existingHistory;
        
        await updateDoc(taskRef, updates);
        
        this.showNotification(newCompletedState ? "✅ Task completed! Progress set to 100%" : "📋 Task reopened", "success");
    } catch (error) { 
        console.error("Error toggling task:", error);
        this.showNotification("Failed to update task", "error");
    }
}

    async deleteTask(taskId) {
        if (!confirm("Delete this task?")) return;
        try {
            await deleteDoc(doc(db, "users", this.currentUser.uid, "tasks", taskId));
            this.showNotification("Task deleted", "info");
        } catch (error) {
            console.error("Error deleting task:", error);
        }
    }
    
    // ========== ADD THIS METHOD ==========

async updateTaskProgressWithNote(taskId, currentProgress, newProgress, note) {
    if (newProgress < 0) newProgress = 0;
    if (newProgress > 100) newProgress = 100;
    if (newProgress === currentProgress) return;
    
    try {
        const task = this.tasks.find(t => t.id == taskId);
        const progressRecord = {
            id: Date.now(),
            from: currentProgress,
            to: newProgress,
            note: note || "",
            timestamp: new Date().toISOString()
        };
        
        const taskRef = doc(db, "users", this.currentUser.uid, "tasks", taskId);
        const taskDoc = await getDoc(taskRef);
        const existingHistory = taskDoc.exists() ? (taskDoc.data().progressHistory || []) : [];
        existingHistory.push(progressRecord);
        
        // Auto-complete if progress reaches 100%
        const shouldComplete = newProgress === 100;
        
        await updateDoc(taskRef, {
            progress: newProgress,
            progressHistory: existingHistory,
            completed: shouldComplete ? true : (task?.completed || false),
            updatedAt: new Date().toISOString()
        });
        
        if (shouldComplete && currentProgress < 100) {
            this.showNotification("🎉 Task completed! Great job!", "success");
        } else {
            this.showNotification(`Progress updated to ${newProgress}%`, "success");
        }
    } catch (error) {
        console.error("Error updating progress:", error);
        this.showNotification("Failed to update progress", "error");
    }
}

async showProgressHistoryWithNote(taskId) {
    try {
        const taskRef = doc(db, "users", this.currentUser.uid, "tasks", taskId);
        const taskDoc = await getDoc(taskRef);
        const task = this.tasks.find(t => t.id == taskId);
        const history = taskDoc.exists() ? (taskDoc.data().progressHistory || []) : [];
        
        let historyHtml = '<div style="max-height: 450px; overflow-y: auto;">';
        
        if (history.length === 0) {
            historyHtml += '<p style="text-align: center; color: #64748b; padding: 1rem;">No progress history yet. Update progress to see changes!</p>';
        } else {
            const sortedHistory = [...history].reverse();
            historyHtml += sortedHistory.map(record => `
                <div class="progress-history-item">
                    <div style="flex: 1;">
                        <div>
                            <span class="progress-history-old">${record.from}%</span> → 
                            <span class="progress-history-new">${record.to}%</span>
                        </div>
                        ${record.note ? `<div class="progress-history-note"><i class="fas fa-pencil-alt"></i> ${this.escapeHtml(record.note)}</div>` : ''}
                    </div>
                    <div class="progress-history-time">${new Date(record.timestamp).toLocaleString()}</div>
                </div>
            `).join('');
        }
        historyHtml += '</div>';
        
        const modal = document.createElement('div');
        modal.className = 'modal show';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h3>📊 Progress History: ${this.escapeHtml(task?.title || 'Task')}</h3>
                    <span class="close-history-modal" style="cursor: pointer; font-size: 1.5rem;">&times;</span>
                </div>
                <div class="modal-body">
                    ${historyHtml}
                </div>
                <div class="modal-footer">
                    
                    <button class="btn-secondary close-history-btn">Close</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        
        const closeModal = () => modal.remove();
        modal.querySelectorAll('.close-history-modal, .close-history-btn').forEach(btn => {
            btn.addEventListener('click', closeModal);
        });
        
        modal.querySelector('.add-note-btn')?.addEventListener('click', async () => {
            closeModal();
            const currentProgress = task?.progress || 0;
            const newProgress = prompt(`Current progress: ${currentProgress}%\nEnter new progress percentage (0-100):`, currentProgress);
            if (newProgress !== null) {
                const newProgressNum = parseInt(newProgress);
                if (!isNaN(newProgressNum) && newProgressNum >= 0 && newProgressNum <= 100) {
                    const note = prompt("Add a note about this update:", "");
                    await this.updateTaskProgressWithNote(taskId, currentProgress, newProgressNum, note || "");
                } else {
                    this.showNotification("Please enter a number between 0 and 100", "error");
                }
            }
        });
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
        
    } catch (error) {
        console.error("Error loading progress history:", error);
        this.showNotification("Failed to load history", "error");
    }
}

    async editTask(taskId, currentTask) {
        console.log("Editing task:", taskId);
        this.currentEditingTaskId = taskId;
        
        const titleInput = document.getElementById("editTaskTitle");
        const descInput = document.getElementById("editTaskDesc");
        const prioritySelect = document.getElementById("editTaskPriority");
        const dueDateInput = document.getElementById("editTaskDueDate");
        
        if (titleInput) titleInput.value = currentTask.title;
        if (descInput) descInput.value = currentTask.description || "";
        if (prioritySelect) prioritySelect.value = currentTask.priority || "medium";
        if (dueDateInput) dueDateInput.value = currentTask.dueDate || "";
        
        const modal = document.getElementById("editTaskModal");
        if (modal) {
            modal.classList.add("show");
        }
    }

    async clearCompletedTasks() {
        const completedTasks = this.tasks.filter(t => t.completed);
        if (completedTasks.length === 0) {
            this.showNotification("No completed tasks", "info");
            return;
        }
        if (!confirm(`Delete ${completedTasks.length} completed tasks?`)) return;
        
        try {
            const batch = writeBatch(db);
            completedTasks.forEach(task => {
                batch.delete(doc(db, "users", this.currentUser.uid, "tasks", task.id));
            });
            await batch.commit();
            this.showNotification(`${completedTasks.length} tasks cleared`, "success");
        } catch (error) {
            console.error("Error clearing tasks:", error);
        }
    }

    updateStats() {
        const total = this.tasks.length;
        const completed = this.tasks.filter(t => t.completed).length;
        const pending = total - completed;
        const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
        
        if (this.statPending) this.statPending.innerText = pending;
        if (this.statCompleted) this.statCompleted.innerText = completed;
        if (this.statTotal) this.statTotal.innerText = total;
        if (this.progressBar) this.progressBar.style.width = `${percentage}%`;
        if (this.progressText) this.progressText.innerText = `${percentage}% Complete`;
        if (this.taskCountSpan) this.taskCountSpan.innerText = `(${total} tasks)`;
    }

    setActiveFilter(filter) {
        this.currentFilter = filter;
        this.filterBtns.forEach(btn => {
            if (btn.dataset.filter === filter) {
                btn.classList.add("active");
            } else {
                btn.classList.remove("active");
            }
        });
    }

    getFilteredAndSearchedTasks() {
        let tasks = [...this.tasks];
        
        if (this.currentFilter === "pending") {
            tasks = tasks.filter(t => !t.completed);
        } else if (this.currentFilter === "completed") {
            tasks = tasks.filter(t => t.completed);
        }
        
        if (this.searchQuery) {
            tasks = tasks.filter(t => 
                t.title.toLowerCase().includes(this.searchQuery) ||
                (t.description && t.description.toLowerCase().includes(this.searchQuery))
            );
        }
        
        switch(this.currentSort) {
            case "date-desc":
                tasks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                break;
            case "date-asc":
                tasks.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
                break;
            case "due-asc":
                tasks.sort((a, b) => {
                    if (!a.dueDate && !b.dueDate) return 0;
                    if (!a.dueDate) return 1;
                    if (!b.dueDate) return -1;
                    return new Date(a.dueDate) - new Date(b.dueDate);
                });
                break;
            case "priority":
                const priorityOrder = { high: 0, medium: 1, low: 2 };
                tasks.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
                break;
            case "alpha":
                tasks.sort((a, b) => a.title.localeCompare(b.title));
                break;
            default:
                tasks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        }
        
        return tasks;
    }

    getPriorityText(priority) {
        const map = { high: 'High', medium: 'Medium', low: 'Low' };
        return map[priority] || 'Medium';
    }

    showNotification(message, type = "info") {
        const notification = document.createElement("div");
        notification.className = `notification notification-${type}`;
        const icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle';
        notification.innerHTML = `<i class="fas ${icon}"></i><span>${message}</span>`;
        document.body.appendChild(notification);
        setTimeout(() => {
            notification.classList.add("fade-out");
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    // dashboard.js - Replace your renderTasks() method

renderTasks() {
    if (!this.tasksContainer) return;
    const filtered = this.getFilteredAndSearchedTasks();
    
    if (filtered.length === 0) {
        this.tasksContainer.innerHTML = `<div class="empty-state"><i class="fas fa-inbox"></i><p>No tasks to display</p></div>`;
        return;
    }
    
    this.tasksContainer.innerHTML = "";
    
    filtered.forEach(task => {
        const card = document.createElement("div");
        card.className = `task-card priority-${task.priority}`;
        if (task.completed) card.classList.add("completed-card");
        
        // Format creation date
        const createdDate = task.createdAt ? new Date(task.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown';
        
        // Progress percentage
        const progress = task.progress || 0;
        
        // Format due date
        let dueDateHtml = '';
        if (task.dueDate) {
            const formattedDate = new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            dueDateHtml = `<i class="far fa-calendar-alt"></i> Due: ${formattedDate}`;
        } else {
            dueDateHtml = `<i class="far fa-calendar-alt"></i> Due: Not set`;
        }
        
        const descHtml = task.description ? `<div class="task-desc">${this.escapeHtml(task.description)}</div>` : "";
        
        card.innerHTML = `
            <div class="task-info">
                <div class="task-title">
                    <span>${this.escapeHtml(task.title)}</span>
                    <span class="priority-badge ${task.priority}">${this.getPriorityText(task.priority)}</span>
                </div>
                ${descHtml}
                <div class="task-due-date">
                    ${dueDateHtml}
                </div>
                <div class="task-creation-date">
                    <i class="far fa-calendar-plus"></i> Created: ${createdDate}
                </div>
                <div class="task-actions">
                    <button class="complete-btn" data-id="${task.id}" title="${task.completed ? 'Undo' : 'Complete'}">
                        <i class="fas ${task.completed ? 'fa-undo' : 'fa-check'}"></i>
                    </button>
                    <button class="edit-btn" data-id="${task.id}" title="Edit">
                        <i class="fas fa-pen"></i>
                    </button>
                    <button class="delete-btn" data-id="${task.id}" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
                <div class="task-progress-container">
                    <div class="task-progress-bar-wrapper">
                        <div class="task-progress-bar-fill" style="width: ${progress}%"></div>
                    </div>
                    <span class="task-progress-text">${progress}%</span>
                    <button class="task-progress-open-btn" data-id="${task.id}">✏️ Update</button>
                    <button class="task-progress-history-btn" data-id="${task.id}">📋 History</button>
                </div>
            </div>
        `;
        this.tasksContainer.appendChild(card);
    });
    
    // Event listeners
    document.querySelectorAll(".complete-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const task = this.tasks.find(t => t.id == btn.dataset.id);
            if (task) this.toggleComplete(task.id, task.completed);
        });
    });
    
    document.querySelectorAll(".edit-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const task = this.tasks.find(t => t.id == btn.dataset.id);
            if (task) this.editTask(task.id, task);
        });
    });
    
    document.querySelectorAll(".delete-btn").forEach(btn => {
        btn.addEventListener("click", (e) => this.deleteTask(btn.dataset.id));
    });
    
    document.querySelectorAll(".task-progress-open-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const taskId = btn.dataset.id;
            this.showProgressModal(taskId);
        });
    });
    
    document.querySelectorAll(".task-progress-history-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const taskId = btn.dataset.id;
            this.showProgressHistoryWithNote(taskId);
        });
    });
}

    escapeHtml(str) {
        if (!str) return "";
        const div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }
    
    renderCurrentDate() {
        const dateElem = document.getElementById("currentDate");
        if (dateElem) {
            dateElem.innerText = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        }
    }

    updateProductivityTip() {
        const tips = [
            "Break large tasks into smaller steps",
            "Use the 2-minute rule",
            "Prioritize your most important task",
            "Take regular breaks",
            "Review completed tasks to track progress"
        ];
        const tipEl = document.getElementById("dynamic-tip");
        if (tipEl) {
            tipEl.innerHTML = `<i class="fas fa-lightbulb"></i> ${tips[Math.floor(Math.random() * tips.length)]}`;
        }
    }
}

document.addEventListener("DOMContentLoaded", () => {
    window.taskManager = new FirebaseTaskManager();
});
      