/**
 * Sudoku CSP Solver and Game Logic
 */


// --- CSP Solver Class (Ported from Python) ---
class CSP {
    constructor(variables, domains, constraints) {
        this.variables = variables;
        this.domains = domains;
        this.constraints = constraints;
        this.solution = null;
    }

    solve() {
        // Deep copy domains to ensure we don't mutate the initial state if we re-run
        // In this implementation, 'assignment' just holds the fixed values.
        let assignment = {};
        this.solution = this.backtrack(assignment);
        return this.solution;
    }

    backtrack(assignment) {
        // Check if assignment is complete
        if (Object.keys(assignment).length === this.variables.length) {
            return assignment;
        }

        let varName = this.selectUnassignedVariable(assignment);

        for (let value of this.orderDomainValues(varName, assignment)) {
            if (this.isConsistent(varName, value, assignment)) {
                assignment[varName] = value;

                let result = this.backtrack(assignment);
                if (result !== null) {
                    return result;
                }

                delete assignment[varName];
            }
        }
        return null;
    }

    selectUnassignedVariable(assignment) {
        // MRV Heuristic: Choose variable with fewest legal values
        let unassignedVars = this.variables.filter(v => !(v in assignment));

        // Simple optimization: Just find the one with current smallest domain
        // Ideally we would filter based on forward checking, but standard backtracking checks consistency at assignment
        // Here we just pick the first unassigned for simplicity or can sort by domain size if we tracked dynamic domains.
        // The original python code used `len(self.domains[var])`. Since our domains are static in this simple port,
        // it doesn't add much MRV value unless we did forward checking. 
        // We'll stick to picking the first available to match basic backtracking or randomized for game gen.

        return unassignedVars[0];
    }

    orderDomainValues(varName, assignment) {
        // LCV Heuristic could be here, but we return default domain order
        // For game generation, we might want to shuffle this to create random puzzles!
        // We will handle shuffling in the domain passed to the CSP if needed.
        return this.domains[varName]; // Array or Set
    }

    isConsistent(varName, value, assignment) {
        for (let constraintVar of this.constraints[varName]) {
            if (constraintVar in assignment && assignment[constraintVar] === value) {
                return false;
            }
        }
        return true;
    }
}


// --- Game Controller ---
class SudokuGame {
    constructor() {
        this.boardElement = document.getElementById('sudoku-board');
        this.statusElement = document.getElementById('status-message');
        this.selectedCell = null;
        this.puzzle = []; // 9x9 grid
        this.solution = null;
        this.initialState = []; // to track fixed cells
        this.timerInterval = null;
        this.startTime = null;
        this.timerElement = document.getElementById('timer');

        // Setup static CSP constraints
        this.variables = [];
        this.constraints = {};
        this.initCSPStructure();

        // Bind Controls
        document.getElementById('new-game-btn').addEventListener('click', () => this.startNewGame());
        document.getElementById('solve-btn').addEventListener('click', () => this.solveGame());
        document.getElementById('reset-board-btn').addEventListener('click', () => this.resetBoard());
        document.getElementById('clear-cell').addEventListener('click', () => this.clearSelectedCell());

        // Numpad
        document.querySelectorAll('.num-btn[data-value]').forEach(btn => {
            btn.addEventListener('click', (e) => this.handleInput(parseInt(e.target.dataset.value)));
        });

        // Keyboard support
        document.addEventListener('keydown', (e) => {
            if (!this.selectedCell) return;
            const key = e.key;
            if (key >= '1' && key <= '9') {
                this.handleInput(parseInt(key));
            } else if (key === 'Backspace' || key === 'Delete') {
                this.clearSelectedCell();
            } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
                this.moveSelection(key);
            }
        });

        // Initialize
        this.startNewGame();
    }

    initCSPStructure() {
        const rows = 9;
        const cols = 9;
        this.variables = [];

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const varName = `${r}-${c}`;
                this.variables.push(varName);
                this.constraints[varName] = [];
            }
        }

        // Helper to add constraint if not exists
        const addConstraint = (v1, v2) => {
            if (v1 !== v2 && !this.constraints[v1].includes(v2)) {
                this.constraints[v1].push(v2);
            }
        };

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                let current = `${r}-${c}`;

                // Row Constraints
                for (let k = 0; k < 9; k++) addConstraint(current, `${r}-${k}`);
                // Col Constraints
                for (let k = 0; k < 9; k++) addConstraint(current, `${k}-${c}`);
                // Box Constraints
                let boxR = Math.floor(r / 3) * 3;
                let boxC = Math.floor(c / 3) * 3;
                for (let i = 0; i < 3; i++) {
                    for (let j = 0; j < 3; j++) {
                        addConstraint(current, `${boxR + i}-${boxC + j}`);
                    }
                }
            }
        }
    }

    startNewGame() {
        this.generatePuzzle();
        this.renderBoard();
        this.statusElement.textContent = "New game started! Good luck.";
        this.startTimer();
    }

    startTimer() {
        this.stopTimer();
        this.startTime = Date.now();
        this.timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
            this.timerElement.textContent = this.formatTime(elapsed);
        }, 1000);
        this.timerElement.textContent = "00:00";
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    formatTime(seconds) {
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    }

    generatePuzzle() {
        // 1. Start with empty board
        let emptyDomains = {};
        this.variables.forEach(v => {
            // Shuffle 1-9 for randomness during first solve
            emptyDomains[v] = this.shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        });

        // 2. Solve empty board with random domains -> Random Helper
        // We use CSP to generate a full valid board
        const csp = new CSP(this.variables, emptyDomains, this.constraints);
        const fullSolution = csp.solve();

        if (!fullSolution) {
            console.error("Failed to generate puzzle");
            return;
        }

        // 3. Remove numbers to create puzzle
        // Difficulty: Easy ~40 filled, Medium ~30, Hard ~25
        let clues = 30; // Medium
        let cellsToRemove = 81 - clues;
        let positions = [...this.variables];
        this.shuffleArray(positions);

        this.puzzle = Array(9).fill().map(() => Array(9).fill(0));
        this.initialState = Array(9).fill().map(() => Array(9).fill(false));

        // Copy full solution first
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                let val = fullSolution[`${r}-${c}`];
                this.puzzle[r][c] = val;
            }
        }

        // Remove values
        for (let i = 0; i < cellsToRemove; i++) {
            let [r, c] = positions[i].split('-').map(Number);
            this.puzzle[r][c] = 0;
        }

        // Mark fixed cells
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (this.puzzle[r][c] !== 0) {
                    this.initialState[r][c] = true;
                }
            }
        }

        console.log("Puzzle generated");
    }

    renderBoard() {
        this.boardElement.innerHTML = '';
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.row = r;
                cell.dataset.col = c;

                const val = this.puzzle[r][c];
                if (val !== 0) {
                    cell.textContent = val;
                }

                if (this.initialState[r][c]) {
                    cell.classList.add('fixed');
                } else {
                    cell.addEventListener('click', () => this.selectCell(cell));
                }

                this.boardElement.appendChild(cell);
            }
        }
        this.selectedCell = null;
    }

    selectCell(cell) {
        if (cell.classList.contains('fixed')) return;

        // Remove previous selection
        if (this.selectedCell) {
            this.selectedCell.classList.remove('selected');
        }

        this.selectedCell = cell;
        cell.classList.add('selected');

        // Highlight logic (optional visual aid)
        this.highlightRelated(cell);
    }

    highlightRelated(cell) {
        // Clear old highlights
        document.querySelectorAll('.cell.highlighted').forEach(el => el.classList.remove('highlighted'));

        if (!cell) return;

        const r = parseInt(cell.dataset.row);
        const c = parseInt(cell.dataset.col);
        const val = this.puzzle[r][c]; // Get value if exists

        // Highlight row, col, box
        // (Implementation omitted for brevity to keep it clean, or we can add it)
        // Let's at least highlight same numbers
        if (val !== 0) {
            document.querySelectorAll('.cell').forEach(el => {
                const tr = parseInt(el.dataset.row);
                const tc = parseInt(el.dataset.col);
                if (this.puzzle[tr][tc] === val) {
                    el.classList.add('highlighted');
                }
            });
        }
    }

    handleInput(num) {
        if (!this.selectedCell) return;

        const r = parseInt(this.selectedCell.dataset.row);
        const c = parseInt(this.selectedCell.dataset.col);

        // Update model
        this.puzzle[r][c] = num;


        // Update View
        this.selectedCell.textContent = num;
        this.selectedCell.classList.remove('error');

        // Check for immediate conflicts (optional UI feedback)
        if (!this.isValidMove(r, c, num)) {
            this.selectedCell.classList.add('error');
        } else {
            // Check if game is won
            this.checkWinCondition();
        }

        // Re-highlight if needed
        this.highlightRelated(this.selectedCell);
    }

    isValidMove(r, c, val) {
        // Check Row
        for (let k = 0; k < 9; k++) {
            if (k !== c && this.puzzle[r][k] === val) return false;
        }
        // Check Col
        for (let k = 0; k < 9; k++) {
            if (k !== r && this.puzzle[k][c] === val) return false;
        }
        // Check Box
        let boxR = Math.floor(r / 3) * 3;
        let boxC = Math.floor(c / 3) * 3;
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                let br = boxR + i;
                let bc = boxC + j;
                if ((br !== r || bc !== c) && this.puzzle[br][bc] === val) return false;
            }
        }
        return true;
    }

    clearSelectedCell() {
        if (!this.selectedCell) return;
        const r = parseInt(this.selectedCell.dataset.row);
        const c = parseInt(this.selectedCell.dataset.col);

        this.puzzle[r][c] = 0;
        this.selectedCell.textContent = '';
        this.selectedCell.classList.remove('error');
        this.highlightRelated(this.selectedCell);
    }

    moveSelection(key) {
        if (!this.selectedCell) return;
        let r = parseInt(this.selectedCell.dataset.row);
        let c = parseInt(this.selectedCell.dataset.col);

        if (key === 'ArrowUp') r = Math.max(0, r - 1);
        if (key === 'ArrowDown') r = Math.min(8, r + 1);
        if (key === 'ArrowLeft') c = Math.max(0, c - 1);
        if (key === 'ArrowRight') c = Math.min(8, c + 1);

        // Find cell at new pos
        // DOM retrieval is a bit slow but fine for 81 elements
        const nextCell = Array.from(this.boardElement.children).find(
            cell => parseInt(cell.dataset.row) === r && parseInt(cell.dataset.col) === c
        );

        if (nextCell && !nextCell.classList.contains('fixed')) {
            this.selectCell(nextCell);
        }
    }

    solveGame() {
        this.statusElement.textContent = "Solving...";

        // Prepare data for CSP
        let currentDomains = {};
        let currentAssignment = {};

        // Lock in current non-zero values
        let isValid = true;
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                let val = this.puzzle[r][c];
                if (val !== 0) {
                    currentAssignment[`${r}-${c}`] = val;
                    currentDomains[`${r}-${c}`] = [val];
                    // Verify if current board state is valid before trying to solve
                    if (!this.isValidMove(r, c, val)) {
                        isValid = false;
                    }
                } else {
                    currentDomains[`${r}-${c}`] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
                }
            }
        }

        const csp = new CSP(this.variables, currentDomains, this.constraints);

        // We start backtrack with the current User-set assignment!
        const solution = csp.backtrack(currentAssignment);

        if (solution) {
            this.stopTimer();
            this.statusElement.textContent = "Solved!";
            // Update board for solve
            for (let key in solution) {
                let [r, c] = key.split('-').map(Number);
                this.puzzle[r][c] = solution[key];
            }
            this.renderBoard();
        } else {
            this.statusElement.textContent = "No solution found. Check your inputs!";
        }
    }

    checkWinCondition() {
        // Simple check: is board full and valid?
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (this.puzzle[r][c] === 0) return;
                if (!this.isValidMove(r, c, this.puzzle[r][c])) return;
            }
        }
        this.stopTimer();
        this.statusElement.textContent = "Congratulations! You won!";
    }

    resetBoard() {
        // Clear non-fixed cells
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (!this.initialState[r][c]) {
                    this.puzzle[r][c] = 0;
                }
            }
        }
        this.renderBoard();
        this.statusElement.textContent = "Board reset.";
    }

    shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }
}

// Start Game Logic when DOM loaded
document.addEventListener('DOMContentLoaded', () => {
    new SudokuGame();
});
