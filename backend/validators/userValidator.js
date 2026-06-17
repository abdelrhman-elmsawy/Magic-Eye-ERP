function validateUser(
data
){

const errors=[];

if(
!data.username
?.trim()
){

errors.push(
"Username required"
);

}

if(

data.password &&

data.password
.length<8

){

errors.push(
"Password too short"
);

}

return errors;

}

module.exports={
validateUser
};