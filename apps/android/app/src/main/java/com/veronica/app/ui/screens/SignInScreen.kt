package com.veronica.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.veronica.app.VeronicaViewModel
import com.veronica.app.ui.components.Pill
import com.veronica.app.ui.components.Tone
import com.veronica.app.ui.components.VCard
import com.veronica.app.ui.theme.Ink700
import com.veronica.app.ui.theme.Mist400

@Composable
fun SignInScreen(vm: VeronicaViewModel) {
    var mode by remember { mutableStateOf("signin") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = MaterialTheme.colorScheme.primary,
        unfocusedBorderColor = Ink700,
        focusedTextColor = MaterialTheme.colorScheme.onBackground,
        unfocusedTextColor = MaterialTheme.colorScheme.onBackground,
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 48.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("VERONICA", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(8.dp))
        Text(
            if (mode == "signin") "Welcome back" else "Create your account",
            style = MaterialTheme.typography.headlineLarge,
            color = MaterialTheme.colorScheme.onBackground,
        )
        Spacer(Modifier.height(6.dp))
        Text(
            if (vm.isDemo) {
                "No Firebase project configured — this creates a local demo identity."
            } else {
                "Sign in to pick up your memory and tasks on this device."
            },
            style = MaterialTheme.typography.bodyMedium,
            color = Mist400,
        )

        Spacer(Modifier.height(24.dp))

        if (mode == "signup") {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Name") },
                singleLine = true,
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(12.dp))
        }

        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            colors = fieldColors,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            colors = fieldColors,
            modifier = Modifier.fillMaxWidth(),
        )

        if (error != null) {
            Spacer(Modifier.height(12.dp))
            Text(error!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }

        Spacer(Modifier.height(20.dp))
        Button(
            onClick = {
                error = null
                busy = true
                val done: (String?) -> Unit = { message ->
                    busy = false
                    error = message
                }
                if (mode == "signin") vm.signIn(email, password, done)
                else vm.signUp(email, password, name, done)
            },
            enabled = !busy && email.isNotBlank() && password.isNotBlank(),
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
        ) {
            if (busy) {
                CircularProgressIndicator(
                    modifier = Modifier.height(18.dp),
                    strokeWidth = 2.dp,
                    color = MaterialTheme.colorScheme.onPrimary,
                )
            } else {
                Text(if (mode == "signin") "Sign in" else "Create account", fontWeight = FontWeight.SemiBold)
            }
        }

        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.Center, modifier = Modifier.fillMaxWidth()) {
            Text(
                if (mode == "signin") "No account yet?" else "Already have one?",
                color = Mist400,
                style = MaterialTheme.typography.bodyMedium,
            )
            TextButton(onClick = {
                mode = if (mode == "signin") "signup" else "signin"
                error = null
            }) {
                Text(if (mode == "signin") "Sign up" else "Sign in", color = MaterialTheme.colorScheme.primary)
            }
        }

        Spacer(Modifier.height(4.dp))
        Button(
            onClick = {
                error = null
                if (vm.isDemo) {
                    busy = true
                    vm.signIn("demo@veronica.local", "veronica-demo") { message ->
                        busy = false
                        error = message
                    }
                } else {
                    // Switches this device to the local graph and restarts the app.
                    vm.continueInDemo()
                }
            },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(
                containerColor = MaterialTheme.colorScheme.surfaceVariant,
                contentColor = MaterialTheme.colorScheme.primary,
            ),
        ) {
            Text("Continue in demo mode", fontWeight = FontWeight.SemiBold)
        }

        Spacer(Modifier.height(24.dp))
        VCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Pill(if (vm.isDemo) "demo mode" else "firebase", if (vm.isDemo) Tone.Warn else Tone.Cyan)
            }
            Spacer(Modifier.height(8.dp))
            Text(
                if (vm.isDemo) {
                    "Data stays on this device and inference is simulated. Add Firebase credentials to enable the real hybrid engine."
                } else {
                    "Signed-in data is stored in Cloud Firestore and shared with your Web session. If sign-in is not enabled on the project yet, continue in demo mode."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = Mist400,
                fontSize = 12.sp,
            )
        }
    }
}
