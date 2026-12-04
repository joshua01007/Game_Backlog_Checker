import sqlite3
from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_db
from app.schemas import CategoryCreate, CategoryOut, CategoryUpdate

router = APIRouter(prefix="/api/categories", tags=["categories"])


def sync_category_counts(db: sqlite3.Connection) -> None:
    """Recompute and persist exact game counts on every category row."""
    db.execute(
        """
        UPDATE categories
        SET game_count = (
            SELECT COUNT(*)
            FROM game_categories gc
            WHERE gc.category_id = categories.id
        )
        """
    )


def _row_to_category(row: sqlite3.Row) -> CategoryOut:
    return CategoryOut(
        id=row["id"],
        name=row["name"],
        color=row["color"],
        sort_order=row["sort_order"],
        game_count=row["game_count"],
    )


@router.get("", response_model=list[CategoryOut])
def list_categories(db: sqlite3.Connection = Depends(get_db)) -> list[CategoryOut]:
    rows = db.execute(
        """
        SELECT id, name, color, sort_order, game_count
        FROM categories
        ORDER BY sort_order ASC, name COLLATE NOCASE ASC
        """
    ).fetchall()
    return [_row_to_category(r) for r in rows]


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate, db: sqlite3.Connection = Depends(get_db)
) -> CategoryOut:
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Category name cannot be empty")

    try:
        cursor = db.execute(
            """
            INSERT INTO categories (name, color)
            VALUES (?, ?)
            """,
            (clean_name, payload.color),
        )
        db.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail=f"Category '{clean_name}' already exists",
        )

    row = db.execute(
        "SELECT id, name, color, sort_order, game_count FROM categories WHERE id = ?",
        (cursor.lastrowid,),
    ).fetchone()
    return _row_to_category(row)


@router.patch("/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: sqlite3.Connection = Depends(get_db),
) -> CategoryOut:
    existing = db.execute(
        "SELECT id, name, color, sort_order, game_count FROM categories WHERE id = ?",
        (category_id,),
    ).fetchone()
    if existing is None:
        raise HTTPException(status_code=404, detail="Category not found")

    new_name = payload.name.strip() if payload.name is not None else existing["name"]
    if not new_name:
        raise HTTPException(status_code=400, detail="Category name cannot be empty")

    new_color = payload.color if payload.color is not None else existing["color"]
    new_sort = payload.sort_order if payload.sort_order is not None else existing["sort_order"]

    try:
        db.execute(
            """
            UPDATE categories
            SET name = ?, color = ?, sort_order = ?
            WHERE id = ?
            """,
            (new_name, new_color, new_sort, category_id),
        )
        db.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail=f"Category '{new_name}' already exists",
        )

    updated = db.execute(
        "SELECT id, name, color, sort_order, game_count FROM categories WHERE id = ?",
        (category_id,),
    ).fetchone()
    return _row_to_category(updated)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, db: sqlite3.Connection = Depends(get_db)) -> None:
    cursor = db.execute("DELETE FROM categories WHERE id = ?", (category_id,))
    db.commit()
    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Category not found")
