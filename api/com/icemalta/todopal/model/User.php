<?php
namespace com\icemalta\todopal\model;

require 'com/icemalta/todopal/model/DBConnect.php';

use \JsonSerializable;
use \PDO;
use com\icemalta\todopal\model\DBConnect;

class User implements JsonSerializable
{
    private static $db;
    private int $id;
    private string $email;
    private string $password;
    private string $accessLevel = 'user';

    public function __construct(string $email, string $password, ?string $accessLevel = 'user', ?int $id = 0) {
        $this->email = $email;
        $this->password = $password;
        $this->accessLevel = $accessLevel;
        $this->id = $id;
        self::$db = DBConnect::getInstance()->getConnection();        
    }
    public function jsonSerialize(): array 
    {
        return [
            'id'=>$this->id,
            'email'=>$this->email,
            'accessLevel'=>$this->accessLevel
        ];
    } 

    //Parameters - An instance of the User object
    //Objective - Save an Instance of a user to the Database
    //Behaviour - If user id is 0 it is a new entry, otherwise it is an update.
    //Returns -  The User instance (modified) with the id generated from the DB
    public static function save(User $user): User
    {
 
        if ($user->getId() === 0) {
            // Inserting a new user
            $hashed = password_hash($user->password, PASSWORD_DEFAULT);
            $sql = 'INSERT INTO User(email, password, accessLevel) VALUES (:email, :password, :accessLevel)';
            $sth = self::$db->prepare($sql);
        } else {
            // Updating an existing user
            $hashed = $user->getPassword(); // already hashed, leave it as is
            $sql = 'UPDATE User SET email = :email, password = :password, accessLevel = :accessLevel WHERE id = :id';
            $sth = self::$db->prepare($sql);
            $sth->bindValue('id', $user->getId());
        }
        $sth->bindValue('email', $user->getEmail());
        $sth->bindValue('password', $hashed);
        $sth->bindValue('accessLevel', $user->getAccessLevel());
        $sth->execute();

        //get the User id from the database and place it in the User instance.
        if ($sth->rowCount() > 0 && $user->getId() === 0) {
            $user->setId(self::$db->lastInsertId());
        }
        return $user;
    }

    //Parameters - An instance of the User object
    //Objective - Verifies if this user is in the DB and that given password matches.
    //Behaviour - If the email is in the DB and Password matches, it returns a new authenticated User.
    //Returns -  A new authenticated User instance, or null.
    public static function authenticate(User $user): ?User
    {
        $sql = 'SELECT * FROM User WHERE email = :email';
        $sth = self::$db->prepare($sql);
        $sth->bindValue('email', $user->getEmail());
        $sth->execute();
        $result = $sth->fetch(PDO::FETCH_OBJ);

        if ($result && password_verify($user->password, $result->password)) {
            return new User(
                $result->email,
                $result->password,
                $result->accessLevel,
                $result->id
            );
        }
        return null;
    }

    //Parameters - An instance of the User object
    //Objective - Deletes a User from the DB.
    //Behaviour - Searches for a User in the DB and if present deletes it..
    //Returns -  True if Delete was Successful, or False if User was not found
    public static function delete(User $user): bool
    {
        $sql = 'DELETE FROM User WHERE id = :id';
        $sth = self::$db->prepare($sql);
        $sth->bindValue('id', $user->getId());
        $sth->execute();
        return $sth->rowCount() > 0;
    }

    //Parameters - An instance of the User object
    //Objective - To load a todo object from DB
    //Behaviour - If the userID and the specific todo id is in the Todo Table in DB, it returns this Todo object.
    //Returns -  A single User object, or a null.  
    public static function loadSingle(int $id): ?User
    {
        self::$db = DBConnect::getInstance()->getConnection();  
        $sql = 'SELECT email, password, accessLevel, id
                FROM User WHERE id= :id';
        $sth = self::$db->prepare($sql);
        $sth->bindValue('id', $id);
        $sth->execute();
        $users = $sth->fetchAll(PDO::FETCH_FUNC, fn(...$fields) => new User(...$fields));
        return $users[0] ?? null;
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

    public function getEmail(): string
    {
        return $this->email;
    }

    public function setEmail(string $email): self
    {
        $this->email = $email;
        return $this;
    }

    public function getPassword(): string
    {
        return $this->password;
    }

    public function setPassword(string $password): self
    {
        $this->password = $password;
        return $this;
    }

    public function getAccessLevel(): string
    {
        return $this->accessLevel;
    }

    public function setAccessLevel(string $accessLevel): self
    {
        $this->accessLevel = $accessLevel;
        return $this;
    }
}