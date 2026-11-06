<?php

namespace App\Services;

class SudokuGenerator
{
    public function generate(string $difficulty): array
    {
        $grid = array_fill(0, 9, array_fill(0, 9, 0));
        $this->fillGrid($grid);

        $solution = $grid;

        $removeCount = match ($difficulty) {
            'easy' => 40,
            'medium' => 50,
            'hard' => 55,
            default => 45,
        };

        $puzzle = $this->removeCells($grid, $removeCount);

        return [
            'puzzle' => $this->flatten($puzzle),
            'solution' => $this->flatten($solution),
        ];
    }

    private function fillGrid(array &$grid): bool
    {
        for ($row = 0; $row < 9; $row++) {
            for ($col = 0; $col < 9; $col++) {
                if ($grid[$row][$col] === 0) {
                    $numbers = range(1, 9);
                    shuffle($numbers);
                    foreach ($numbers as $num) {
                        if ($this->isSafe($grid, $row, $col, $num)) {
                            $grid[$row][$col] = $num;
                            if ($this->fillGrid($grid)) {
                                return true;
                            }
                            $grid[$row][$col] = 0;
                        }
                    }
                    return false;
                }
            }
        }
        return true;
    }

    private function isSafe(array $grid, int $row, int $col, int $num): bool
    {
        for ($x = 0; $x < 9; $x++) {
            if ($grid[$row][$x] === $num || $grid[$x][$col] === $num) {
                return false;
            }
        }

        $startRow = $row - ($row % 3);
        $startCol = $col - ($col % 3);
        for ($i = 0; $i < 3; $i++) {
            for ($j = 0; $j < 3; $j++) {
                if ($grid[$startRow + $i][$startCol + $j] === $num) {
                    return false;
                }
            }
        }

        return true;
    }

    private function removeCells(array $grid, int $removeCount): array
    {
        $cells = [];
        for ($r = 0; $r < 9; $r++) {
            for ($c = 0; $c < 9; $c++) {
                $cells[] = [$r, $c];
            }
        }
        shuffle($cells);

        $removed = 0;
        foreach ($cells as [$r, $c]) {
            if ($removed >= $removeCount) {
                break;
            }
            if ($grid[$r][$c] !== 0) {
                $grid[$r][$c] = 0;
                $removed++;
            }
        }

        return $grid;
    }

    private function flatten(array $grid): array
    {
        $flat = [];
        for ($r = 0; $r < 9; $r++) {
            for ($c = 0; $c < 9; $c++) {
                $flat[] = (int) $grid[$r][$c];
            }
        }
        return $flat;
    }
}
