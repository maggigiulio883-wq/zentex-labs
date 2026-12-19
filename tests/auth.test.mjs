import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPair,SignJWT} from 'jose'
import {verifyIdentity,validateConfig,waitForCode} from '../desktop/auth.cjs'

test('Auth0 config accepts only tenant domains and public client IDs',()=>{
  const clientId='a'.repeat(32)
  validateConfig({domain:'example.eu.auth0.com',clientId})
  for(const domain of ['localhost','test.auth0.com.invalid','https://test.auth0.com','test.auth0.com/path'])
    assert.throws(()=>validateConfig({domain,clientId}))
})

test('OIDC verifies issuer, signature, nonce, provider, audience and expiry',async()=>{
  const issuer='https://example.eu.auth0.com/'
  const {publicKey,privateKey}=await generateKeyPair('RS256')
  const check=async (patch={},key=publicKey)=>{
    const token=await new SignJWT({name:'Test',sub:'github|42',nonce:'request',iss:issuer,aud:'app',exp:Math.floor(Date.now()/1000)+3600,...patch})
      .setIssuedAt().setProtectedHeader({alg:'RS256'}).sign(privateKey)
    return verifyIdentity(token,key,issuer,'app','request','github')
  }
  assert.equal((await check()).name,'Test')
  for(const patch of [{iss:'different'},{nonce:'wrong'},{aud:'other'},{sub:'apple|42'},{exp:1}])await assert.rejects(check(patch))
  await assert.rejects(check({},(await generateKeyPair('RS256')).publicKey))
})

test('callback ignores mismatched state and closes after success',async()=>{
  const url='http://127.0.0.1:49371/oauth/callback?code=example&state='
  const result=await waitForCode('test','expected',AbortSignal.timeout(6000),async()=>{
    assert.equal((await fetch(url+'incorrect')).status,400)
    assert.equal((await fetch(url+'expected')).status,200)
  })
  assert.equal(result,'example')
})
