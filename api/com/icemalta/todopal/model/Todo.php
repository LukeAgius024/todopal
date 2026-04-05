<?php
namespace com\icemalta\todopal\model;

use \PDO;
use \JsonSerializable;
use com\icemalta\todopal\model\DBConnect;

class Todo implements JsonSerializable
{
    private static $db;
    private int|string $id = 0;
    private int $userId;
    private ?string $title;
    private int|string $birth = 0;
    private bool $complete = false;
    private ?string $notes;

    public function __construct(
        public int $todoUserId,
        ?string $title = null,
        ?string $notes = null,
        int|string $birth = 0,
        ?bool $complete = false,
        public int|string $todoId = 0
    )
    {
        $this->userId = $todoUserId;
        $this->title = $title;
        $this->birth = $birth;
        $this->complete = $complete;
        $this->notes = $notes;
        $this->id = $todoId;
        self::$db = DBConnect::getInstance()->getConnection();
    }

    
    public function jsonSerialize(): array 
    {
        //since we do not have sensitive data to pass, use get_object_vars
        return get_object_vars($this);
    }   


    //Parameters - An instance of the Todo object
    //Objective - Save an Instance of a Todo to the Database
    //Behaviour - If todo id is 0 it is a new entry, otherwise it is an update.
    //Returns -  The todo instance (modified) with the id generated from the DB
    public static function save(Todo $todo): Todo
    {
        if ($todo->getId() === 0) {
            // Insert a new todo
            $sql = 'INSERT INTO Todo(userId, title, notes) VALUES (:userId, :title, :notes)';
            $sth = self::$db->prepare($sql);
            $sth->bindValue('userId', $todo->getUserId());
        } else {
            // Update an existing todo
            $sql = 'UPDATE Todo SET title = :title, complete = :complete, notes = :notes WHERE id = :id';
            $sth = self::$db->prepare($sql);
            $sth->bindValue('id', $todo->getId());
            $sth->bindValue('complete', $todo->isComplete(), PDO::PARAM_INT);
        }
        $sth->bindValue('title', $todo->getTitle());
        $sth->bindValue('notes', $todo->getNotes());
        $sth->execute();

        if ($sth->rowCount() > 0 && $todo->getId() === 0) {
            $todo->setId(self::$db->lastInsertId());
        }
        return $todo;
    }

    //Parameters - An instance of the todo object
    //Objective - To load a todo object from DB
    //Behaviour - If the userID is in the Todo Table in DB, it returns a array of Todo objects.
    //Returns -  An array of Todo objects, or an empty array.   
    public static function load(Todo $todo): array
    {
        $sql = 'SELECT userId, title, notes, birth, complete, id FROM Todo WHERE userId = :userId ORDER BY birth DESC';
        $sth = self::$db->prepare($sql);
        $sth->bindValue('userId', $todo->getUserId());
        $sth->execute();
        $todos = $sth->fetchAll(PDO::FETCH_FUNC, fn(...$fields) => new Todo(...$fields));
        return $todos;
    }

    //Parameters - An instance of the todo object
    //Objective - To load a todo object from DB
    //Behaviour - If the userID and the specific todo id is in the Todo Table in DB, it returns this Todo object.
    //Returns -  A single Todo object, or a null.  
    public static function loadSingle(Todo $todo): ?Todo
    {
        $sql = 'SELECT userId, title, notes, birth, complete, id 
                FROM Todo WHERE userId = :userId AND id = :id';
        $sth = self::$db->prepare($sql);
        $sth->bindValue('userId', $todo->getUserId());
        $sth->bindValue('id', $todo->getId());
        $sth->execute();
        $todos = $sth->fetchAll(PDO::FETCH_FUNC, fn(...$fields) => new Todo(...$fields));
        return $todos[0] ?? null;
    }


    //Parameters - An instance of the Todo object
    //Objective - Deletes a Todo from the DB.
    //Behaviour - Searches for a Todo in the DB and if present deletes it..
    //Returns -  True if Delete was Successful, or False if User was not found
    public static function delete(Todo $todo): bool
    {
        $sql = 'DELETE FROM Todo WHERE id = :id';
        $sth = self::$db->prepare($sql);
        $sth->bindValue('id', $todo->getId());
        $sth->execute();
        return $sth->rowCount() > 0;
    }

    public function getId(): int
    {
        return $this->id;
    }

    public function setId(int $id): self
    {
        $this->id = $id;
        return $this;
    }

    public function getUserId(): int
    {
        return $this->userId;
    }

    public function setUserId(int $userId): self
    {
        $this->userId = $userId;
        return $this;
    }

    public function getTitle(): string
    {
        return $this->title;
    }

    public function setTitle(string $title): self
    {
        $this->title = $title;
        return $this;
    }

    public function getBirth(): ?int
    {
        return $this->birth;
    }

    public function setBirth(int $birth): self
    {
        $this->birth = $birth;
        return $this;
    }

    public function isComplete(): bool
    {
        return $this->complete;
    }

    public function setComplete(bool $complete): self
    {
        $this->complete = $complete;
        return $this;
    }

    public function getNotes(): ?string
    {
        return $this->notes;
    }

    public function setNotes(string $notes): self
    {
        $this->notes = $notes;
        return $this;
    }
}